import os
import re
import numpy as np
import pandas as pd
from fastapi import HTTPException
import pdfplumber

from core.config import UPLOAD_FOLDER

def _boq_clean_text(value):
    if value is None:
        return ""
    if isinstance(value, float) and pd.isna(value):
        return ""
    text = str(value).replace("\xa0", " ").strip()
    return re.sub(r"\s+", " ", text)

def _boq_normalize_header(value):
    text = _boq_clean_text(value).lower()
    text = text.replace(".", "").replace(":", "")
    return re.sub(r"[\s_\-]+", " ", text)

def _boq_format_identifier(value):
    text = _boq_clean_text(value)

    if not text:
        return ""

    if re.fullmatch(r"-?\d+\.0+", text):
        return text.split(".")[0]

    return text

def _boq_find_header(df):
    aliases = {
        "sl_no": [
            r"^sl\s*no$",
            r"^sl$",
            r"^sn$",
            r"^item\s*no$",
            r"^item$",
            r"^serial\s*no$",
        ],
        "description": [
            r"description",
            r"^description of work$",
            r"^descriptions?$",
        ],
        "unit": [
            r"^unit$",
            r"^units?$",
        ],
        "qty": [
            r"^qty$",
            r"^quantity$",
            r"^qnty$",
        ],
        "rate": [
            r"^rate$",
            r"^unit rate$",
        ],
        "amount": [
            r"^amount$",
            r"^total amount$",
        ],
    }

    best = None

    for row_index, row in df.iterrows():

        values = [
            _boq_normalize_header(value)
            for value in row.tolist()
        ]

        score = 0
        positions = {}

        for field, patterns in aliases.items():

            for column_index, value in enumerate(values):

                if any(
                    re.search(pattern, value)
                    for pattern in patterns
                ):
                    score += 1
                    positions[field] = column_index
                    break

        if "description" not in positions:
            continue

        if score < 3:
            continue

        adjusted_score = score

        if (
            "sl_no" in positions
            and positions["sl_no"] < positions["description"]
        ):
            adjusted_score += 1

        if (
            "unit" in positions
            and positions["unit"] > positions["description"]
        ):
            adjusted_score += 1

        candidate = (
            adjusted_score,
            row_index,
            positions,
        )

        if best is None or candidate[0] > best[0]:
            best = candidate

    return best

def _boq_is_numeric_identifier(value):
    return bool(
        re.fullmatch(
            r"\d+(?:\.\d+)*",
            _boq_clean_text(value),
        )
    )

def _boq_is_lower_letter_identifier(value):
    return bool(
        re.fullmatch(
            r"[a-z]",
            _boq_clean_text(value),
        )
    )

def _boq_is_upper_letter_identifier(value):
    return bool(
        re.fullmatch(
            r"[A-Z]",
            _boq_clean_text(value),
        )
    )

def _boq_is_location_label(value):
    text = _boq_clean_text(value).lower()

    keywords = [
        "ground floor",
        "first floor",
        "second floor",
        "third floor",
        "fourth floor",
        "basement",
        "terrace",
        "roof",
        "floor",
        "steps",
        "staircase",
        "lobby",
        "hall inside",
        "inside",
        "ground",
        "first",
        "second",
        "third",
    ]

    return (
        len(text) <= 60
        and any(
            keyword in text
            for keyword in keywords
        )
    )

def _boq_has_billable_data(
    unit,
    quantity,
    rate,
    amount,
):
    def meaningful(value):
        text = _boq_clean_text(value)

        if not text:
            return False

        if text in {
            ".",
            "-",
            "—",
            "_",
            "N/A",
            "NA",
        }:
            return False

        return True

    if any(
        meaningful(value)
        for value in (
            unit,
            quantity,
            rate,
        )
    ):
        return True

    amount_text = _boq_clean_text(amount)

    return (
        meaningful(amount_text)
        and amount_text not in {
            "0",
            "0.0",
            "0.00",
            "0.000",
        }
    )

def _boq_is_final_row(all_text):
    upper = all_text.upper().strip()

    return (
        bool(
            re.search(
                r"\bTOTAL\s+AMOUNT\b",
                upper,
            )
        )
        or upper.startswith("( RUPEES")
        or upper.startswith("RUPEES ")
        or upper.startswith("NOTE")
        or upper.startswith("GST EXTRA")
    )

def _boq_parse_dataframe(df):
    """
    Converts different BOQ layouts into one canonical structure.

    Supported source patterns include:
    - Sl No / Description of Work / Unit / Qty / Rate / Amount
    - SL.NO / DESCRIPTION / UNIT / QUANTITY / RATE / AMOUNT
    - SN / Description / Unit / Qty / Rate / Amount
    - Item No / Description / ...

    The parser never converts BOQ identifiers into numbers.
    It preserves source identifiers such as:
        1
        1.1
        2.3
        A
        B
    """

    df = df.copy()

    df = df.replace(
        [np.inf, -np.inf],
        "",
    )

    header = _boq_find_header(df)

    if header is None:
        return {
            "columns": [],
            "rows": [],
            "warnings": [
                "Could not identify the BOQ header row."
            ],
        }

    _, header_row, positions = header

    rows = []
    warnings = []

    current_parent = None

    for source_row_index in range(
        header_row + 1,
        len(df),
    ):

        source_values = df.iloc[
            source_row_index
        ].tolist()

        if not any(
            _boq_clean_text(value)
            for value in source_values
        ):
            continue

        def get_value(field):
            column_index = positions.get(field)

            if (
                column_index is None
                or column_index >= len(source_values)
            ):
                return ""

            return source_values[column_index]

        source_sl_no = _boq_format_identifier(
            get_value("sl_no")
        )

        description = _boq_clean_text(
            get_value("description")
        )

        unit = _boq_clean_text(
            get_value("unit")
        )

        quantity = _boq_clean_text(
            get_value("qty")
        )

        rate = _boq_clean_text(
            get_value("rate")
        )

        amount = _boq_clean_text(
            get_value("amount")
        )

        all_text = " ".join(
            _boq_clean_text(value)
            for value in source_values
            if _boq_clean_text(value)
        )

        if _boq_is_final_row(all_text):
            break

        upper_all = all_text.upper()

        if re.search(
            r"\bTOTAL\s+FOR\b",
            upper_all,
        ):
            current_parent = None
            continue

        if re.search(
            r"\bTOTAL\s+QUANTITY\b",
            upper_all,
        ):
            continue

        if (
            _boq_is_upper_letter_identifier(
                source_sl_no
            )
            and description
            and not _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):
            current_parent = None
            continue

        if (
            _boq_is_numeric_identifier(
                source_sl_no
            )
            and description
        ):

            has_data = _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )

            if (
                current_parent
                and source_sl_no
                == current_parent["id"]
                and _boq_is_location_label(
                    description
                )
                and has_data
            ):
                rows.append({
                    "Sl.No.": source_sl_no,
                    "Descriptions": (
                        f'{current_parent["description"]}'
                        f" — {description}"
                    ),
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

                continue

            if has_data:
                rows.append({
                    "Sl.No.": source_sl_no,
                    "Descriptions": description,
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

            current_parent = {
                "id": source_sl_no,
                "description": description,
            }

            continue

        if (
            source_sl_no
            and _boq_is_lower_letter_identifier(
                source_sl_no
            )
            and current_parent
        ):

            if _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            ):
                detail_description = description

                if detail_description:
                    combined_description = (
                        f'{current_parent["description"]}'
                        f" — {detail_description}"
                    )
                else:
                    combined_description = (
                        current_parent["description"]
                    )

                rows.append({
                    "Sl.No.": current_parent["id"],
                    "Descriptions": combined_description,
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

            continue

        if (
            source_sl_no
            and _boq_is_upper_letter_identifier(
                source_sl_no
            )
            and _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):
            rows.append({
                "Sl.No.": source_sl_no,
                "Descriptions": description,
                "Unit": unit,
                "Qty": quantity,
                "Rate": rate,
                "Amount": amount,
            })

            current_parent = {
                "id": source_sl_no,
                "description": description,
            }

            continue

        if (
            not source_sl_no
            and current_parent
            and _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):

            if description:
                combined_description = (
                    f'{current_parent["description"]}'
                    f" — {description}"
                )
            else:
                combined_description = (
                    current_parent["description"]
                )

            rows.append({
                "Sl.No.": current_parent["id"],
                "Descriptions": combined_description,
                "Unit": unit,
                "Qty": quantity,
                "Rate": rate,
                "Amount": amount,
            })

    if not rows:
        warnings.append(
            "No billable BOQ rows were detected."
        )

    return {
        "columns": [
            "Sl.No.",
            "Descriptions",
            "Unit",
            "Qty",
            "Rate",
            "Amount",
        ],
        "rows": rows,
        "warnings": warnings,
    }

def _boq_project_folder(project_id: str):
    return os.path.join(UPLOAD_FOLDER, "boq", str(project_id))

def _boq_safe_filename(filename: str):
    name = os.path.basename(str(filename or "")).strip()
    if not name:
        raise HTTPException(status_code=400, detail="BOQ filename is required")

    if not name.lower().endswith((".xlsx", ".xls", ".xlsm", ".xlsb", ".pdf")):
        raise HTTPException(
            status_code=400,
            detail="Unsupported BOQ file type. Upload .xlsx, .xls, .xlsm, .xlsb, .pdf."
        )

    return name

def _boq_list_files(project_id: str):
    project_folder = _boq_project_folder(project_id)

    if not os.path.isdir(project_folder):
        return []

    files = []
    for name in os.listdir(project_folder):
        path = os.path.join(project_folder, name)
        if (
            os.path.isfile(path)
            and name.lower().endswith((".xlsx", ".xls", ".xlsm", ".xlsb"))
        ):
            files.append(name)

    return sorted(files, key=lambda name: name.lower())

def _boq_excel_engine(file_path: str) -> str:
    """Return the pandas engine required for the workbook's Excel format."""
    extension = os.path.splitext(str(file_path))[1].lower()
    engines = {
        ".xlsx": "openpyxl",
        ".xlsm": "openpyxl",
        ".xls": "xlrd",
        ".xlsb": "pyxlsb",
    }
    engine = engines.get(extension)
    if engine is None:
        raise ValueError(
            "Unsupported Excel workbook extension. Supported formats: "
            ".xlsx, .xls, .xlsm, and .xlsb."
        )
    return engine

def _boq_read_excel(file_path: str, **kwargs):
    """Read BOQ data using the matching Excel parser."""
    return pd.read_excel(
        file_path,
        engine=_boq_excel_engine(file_path),
        **kwargs,
    )

def _boq_make_xls_readable(file_path: str) -> str:
    """Validate with the native Excel parser; no office conversion required."""
    engine = _boq_excel_engine(file_path)
    try:
        with pd.ExcelFile(file_path, engine=engine):
            pass
    except Exception as exc:
        message = str(exc).lower()
        if any(term in message for term in (
            "password", "encrypted", "encryption", "decrypt",
        )):
            raise ValueError(
                "This workbook is password-protected or encrypted. "
                "Remove its password and upload it again."
            ) from exc
        raise ValueError(
            "The file is not a valid or readable Excel workbook, or it is "
            "corrupted. Save it again from Excel and retry."
        ) from exc
    return file_path

def _boq_convert_pdf_to_xlsx(pdf_path: str) -> str:
    extractedRows = []
    headerFound = False

    with pdfplumber.open(pdf_path) as pdf:
        if len(pdf.pages) > 50:
            raise ValueError(
                f"PDF has {len(pdf.pages)} pages, which exceeds the 50-page limit for BOQ uploads."
            )
        
        for padeIdx, page in enumerate(pdf.pages):
            tables = page.extract_tables() or []
            for table in tables:
                for row in table:
                    if not row:
                        continue
                    cleanedRow = [
                        _boq_clean_text(cell) if cell is not None else ""
                        for cell in row
                    ]
                    if any(cleanedRow):
                        extractedRows.append(cleanedRow)

            if not headerFound and extractedRows:
                maxCols = max(len(r) for r in extractedRows)
                padded = [r + [""] * (maxCols - len(r)) for r in extractedRows]
                if _boq_find_header(pd.DataFrame(padded)) is not None:
                    header_found = True

            if padeIdx >= 4 and not headerFound:
                raise ValueError(
                    "Could not detect standard BOQ columns (Sl. No., Description, Unit, Qty, Rate, Amount) in the first 5 pages of this PDF."
                )

    if not extractedRows:
        raise ValueError(
            "No tabular BOQ rows could be extracted from this PDF. "
            "Ensure the PDF contains selectable table data (not a scanned image)."
        )

    maxCols = max(len(r) for r in extractedRows)
    paddedRows = [r + [""] * (maxCols - len(r)) for r in extractedRows]

    df  = pd.DataFrame(paddedRows)
    if _boq_find_header(df) is None:
        raise ValueError(
            "Could not detect standard BOQ columns (Sl. No., Description, Unit, Qty, Rate, Amount) in the uploaded PDF."
        )

    xlsxPath = os.path.splitext(pdf_path)[0] + ".xlsx"
    with pd.ExcelWriter(xlsxPath, engine="openpyxl") as writer:
        df.to_excel(writer, sheet_name="BOQ", index=False, header=False)

    try:
        os.remove(pdf_path)
    except:
        pass

    return xlsxPath


def _boq_choose_primary_sheet(file_path: str, sheet_names: list[str]):
    """Choose the sheet containing the BOQ even if it is not named BOQ."""
    if not sheet_names:
        return None

    exact = {name.strip().lower(): name for name in sheet_names}
    if "boq" in exact:
        return exact["boq"]

    for name in sheet_names:
        if "boq" in name.lower():
            return name

    for name in sheet_names:
        try:
            preview = _boq_read_excel(file_path, sheet_name=name, header=None, nrows=40)
            if _boq_find_header(preview) is not None:
                return name
        except Exception:
            continue

    return sheet_names[0]
