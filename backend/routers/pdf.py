import os
import re
import pdfplumber
from fastapi import APIRouter, File, UploadFile

from core.config import UPLOAD_FOLDER
from services.pdf_parser import ordinal

router = APIRouter()

@router.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):

    file_path = os.path.join(UPLOAD_FOLDER, file.filename)

    with open(file_path, "wb") as buffer:
        buffer.write(await file.read())

    extracted_text = ""

    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            text = page.extract_text()

            if text:
                extracted_text += text + "\n"
    with open("debug.txt", "w", encoding="utf-8") as f:
        f.write(extracted_text)
        report_type = "unknown"
    text_upper = extracted_text.upper()
    if "DAILY PROGRESS REPORT" in text_upper:
        report_type = "daily"
    elif re.search(
        r"DAILY REPORT\s*-\s*\d{1,2}\s+[A-Z]{3}",
        text_upper
    ):
        report_type = "monthly"
    total_labours_match = re.search(
        r"Total Labours on-site\s+(\d+)",
        extracted_text,
        re.IGNORECASE
    )
    monthly_total_labours = 0
    if total_labours_match:
        monthly_total_labours = int(
            total_labours_match.group(1)
        )

    lines = [
    line.strip()
    for line in extracted_text.split("\n")
    if line.strip()
    ]
    site = "Unknown Site"

    for i, line in enumerate(lines):
        if "DAILY PROGRESS REPORT" in line.upper():
            if i + 1 < len(lines):
                site = lines[i + 1]
            break

    if site == "Unknown Site" and report_type == "monthly":
        for i, line in enumerate(lines):
            if "DAILY REPORT" in line.upper():
                if i + 1 < len(lines):
                    site = lines[i + 1].strip()
                break

    contractors = re.findall(
    r"([A-Za-z0-9& ]+?)\(Count wise\)",
    extracted_text
    )
    contractors = [
        c.strip()
        for c in contractors
        ]
    contractor_daily_labour = {}
    contractor_daily_skilled = {}
    contractor_daily_unskilled = {}
    contractor_labour = {}

    for idx, contractor in enumerate(contractors):
        vendor_match = re.search(
            rf"Vendor:\s*{re.escape(contractor)}.*?Labour \(By count\)",
            extracted_text,
            re.IGNORECASE | re.DOTALL
        )
        start = vendor_match.start() if vendor_match else -1
        current_vendor_end = start + len(f"Vendor: {contractor}")
        next_vendor = re.search(
            r"Vendor:",
            extracted_text[current_vendor_end:],
            re.IGNORECASE
        )
        if next_vendor:
            end=start + 1 + next_vendor.start()
            section=extracted_text[start:end]
        else:
            section = extracted_text[start:]
        skilled = 0
        unskilled = 0
        daily_attendance = {}

        skilled_section = re.search(
        r"Skilled Labour(.*?)Unskilled Labour",
        section,
        re.DOTALL | re.IGNORECASE
        )
        if skilled_section:
            skilled = sum(
                int(x)
                for x in re.findall(
                    r"[A-Za-z ]+\s+(\d+)",
                skilled_section.group(1)
                )
            )
        unskilled_section = re.search(
            r"Unskilled Labour(.*?)(?:\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}|$)",
            section,
            re.DOTALL | re.IGNORECASE
        )
        if unskilled_section:
            unskilled = sum(
                int(x)
                for x in re.findall(
                    r"[A-Za-z ]+\s+(\d+)",
                    unskilled_section.group(1)
                )
            )

        if report_type == "monthly":
            skilled = 0
            unskilled = 0

            mason_match = re.search(
                r"(?m)^Mason\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            helper_match = re.search(
                r"(?m)^Helper\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if mason_match:
                skilled += int(mason_match.group(1))
            if helper_match:
                unskilled += int(helper_match.group(1))

            skilled_match = re.search(
                r"(?m)^Skilled\s+(\d+)\s*P",
                section,
                re.IGNORECASE

            )
            unskilled_match = re.search(
                r"(?m)^Unskilled\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if skilled_match:
                skilled += int(skilled_match.group(1))
            if unskilled_match:
                unskilled += int(unskilled_match.group(1))

            daily_wages_match = re.search(
                r"Daily wages\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if (
                daily_wages_match
                and skilled == 0
                and unskilled == 0
            ):
                skilled = int(
                    daily_wages_match.group(1)
                )

        daily_records_match = re.search(
            r"Daily Records(.*?)(?:Work Updates|$)",
            section,
            re.DOTALL | re.IGNORECASE
        )
        if daily_records_match:
            daily_text = daily_records_match.group(1)
            blocks = re.split(
                r"(?=Labour\s+(?:Total\s+)?\d+\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC))",
                daily_text,
                flags=re.IGNORECASE
            )
        else:
             blocks = []
        contractor_daily_labour[contractor] = {}
        contractor_daily_skilled[contractor] = {}
        contractor_daily_unskilled[contractor] = {}
        for block in blocks:
            attendance_part = block.split("INVENTORY")[0]
            dates = re.findall(
                r"(\d+)\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)",
                attendance_part,
                re.IGNORECASE
            )
            week_dates = [
                (int(day), month.upper())
                for day, month in dates
            ]
            attendance_rows = []
            for line in attendance_part.splitlines():
                line = re.sub(r"\s+", " ", line.strip())
                if not line:
                    continue
                match_with_p = re.match(
                    r"^([A-Za-z][A-Za-z\s&/-]*?)\s+\d+\s+P\s+((?:\d+\s*)+)$",
                    line,
                    re.IGNORECASE
                )
                if match_with_p:
                    attendance_rows.append(
                        (
                            match_with_p.group(1).strip(),
                            match_with_p.group(2).strip()
                        )
                    )
                    continue
                match_without_p = re.match(
                    r"^([A-Za-z][A-Za-z\s&/-]*?)\s+((?:\d+\s*)+)$",
                    line,
                    re.IGNORECASE
                )
                if match_without_p:
                    values = re.findall(
                        r"\d+",
                        match_without_p.group(2)
                    )
                    if len(values) == len(week_dates):
                        attendance_rows.append(
                            (
                                match_without_p.group(1).strip(),
                                match_without_p.group(2).strip()
                            )
                        )
            SKILLED_TYPES = [
                "Mason",
                "Skilled",
                "Semi Skilled",
                "Daily Wages",
                "Labour"
            ]
            UNSKILLED_TYPES = [
                "Helper",
                "Unskilled"
            ]
            for row_index, row in enumerate(attendance_rows):
                labour_type = row[0].strip().title()
                values = [
                    int(x)
                    for x in re.findall(r"\d+", row[1])
                ]
                values = values[:len(week_dates)]
                for (day, month), count in zip(week_dates,values):
                    date_key = f"{ordinal(day)} {month.title()} 2026"
                    contractor_daily_labour[contractor][date_key] = (
                        contractor_daily_labour[contractor].get(
                            date_key,
                            0
                        ) + count
                    )
                    if labour_type in SKILLED_TYPES:
                        contractor_daily_skilled[contractor][date_key] = (
                            contractor_daily_skilled[contractor].get(
                                date_key,
                                0
                            ) + count
                        )
                    elif labour_type in UNSKILLED_TYPES:
                        contractor_daily_unskilled[contractor][date_key] = (
                            contractor_daily_unskilled[contractor].get(
                                date_key,
                                0
                            ) + count
                        )
        if skilled == 0 and unskilled == 0:
            contractor_labour[contractor] = {
                "skilled": sum(
                    contractor_daily_skilled[contractor].values()
                ),
                "unskilled": sum(
                    contractor_daily_unskilled[contractor].values()
                )
            }
        else:
            contractor_labour[contractor] = {
                "skilled": skilled,
                "unskilled": unskilled
            }

    records = []

    current_date = ""
    work_updates = extracted_text.split("Work Updates")[-1]

    records = []
    current_contractor = ""
    lines = work_updates.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if "Count wise" in line:
            current_contractor=line
            current_contractor = re.sub(r"\(Count wise\)","", current_contractor).strip()
        date_match = re.search(
        r"\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}",
        line
        )
        if date_match:
            current_date = date_match.group()
        if "Overall Remarks-" in line:
            activity_block = line
            j = i + 1
            while j < len(lines):
                next_line = lines[j].strip()
                if "Powered by getpowerplay.in" in next_line:
                    break
                if re.search(
                    r"\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}",
                    next_line
                ):
                    break

                if "Count wise" in next_line:
                    break

                activity_block += " " + next_line
                j += 1
            quantities = re.findall(
                r"=\s*(\d+\.\d+)",
                activity_block
            )
            quantity = sum(
                float(q)
                for q in quantities
            )
            full_remark = activity_block.replace(
                "Overall Remarks-",
                ""
            ).strip()
            activity = activity_block.replace(
                "Overall Remarks-",""
            )
            activity = re.sub(
                r"Powered by getpowerplay\.in.*",
                "",
                activity,
                flags=re.IGNORECASE
            )
            activity = re.sub(
                r"-?\d+.*?=\s*\d+\.\d+\s*(?:sft|rft|cum|sqm)?","",
                activity,
                flags=re.IGNORECASE
            )
            activity = activity.strip(" -")
            records.append({
                "date": current_date,
                "contractor": current_contractor,
                "quantity": full_remark,
                "quantity_numeric": quantity,
                "skilled": contractor_daily_skilled.get(
                    current_contractor,
                    {}
                ).get(
                    current_date,
                    0
                ),
                "unskilled": contractor_daily_unskilled.get(
                    current_contractor,
                    {}
                ).get(
                    current_date,
                    0
                )
            })
            i = j
            continue
        i += 1
    records.sort(
        key=lambda x: int(
            re.search(r"\d+", x["date"]).group()
            )
            )
    contractor_summary = []
    for contractor, labour in contractor_labour.items():
        skilled = labour.get("skilled", 0)
        unskilled = labour.get("unskilled", 0)
        contractor_summary.append({
        "contractor": contractor,
        "skilled": skilled,
        "unskilled": unskilled,
        "total": skilled + unskilled
        })
    return {
        "report_type": report_type,
        "site": site,
        "contractor": contractors,
        "type_of_work": "Contract",
        "skilled_labour": sum(
            x["skilled"]
            for x in contractor_labour.values()
        ),
        "unskilled_labour": sum(
            x["unskilled"]
            for x in contractor_labour.values()
        ),
        "total_labourers": sum(
            x["skilled"] + x["unskilled"]
            for x in contractor_labour.values()
        ),
        "contractor_summary": contractor_summary,
        "records": records
    }
