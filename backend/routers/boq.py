import os
import sqlite3
import numpy as np
import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile
from services.boq_parser import _boq_convert_pdf_to_xlsx

from core.config import DATABASE_PATH
from services.boq_parser import (
    _boq_choose_primary_sheet,
    _boq_list_files,
    _boq_make_xls_readable,
    _boq_parse_dataframe,
    _boq_project_folder,
    _boq_read_excel,
    _boq_safe_filename,
)

router = APIRouter()

@router.post("/upload-boq/{project_id}")
async def upload_boq(project_id: str, file: UploadFile = File(...)):

    project_folder = _boq_project_folder(project_id)
    os.makedirs(project_folder, exist_ok=True)

    safe_filename = _boq_safe_filename(file.filename)
    file_path = os.path.join(project_folder, safe_filename)

    for existing_name in _boq_list_files(project_id):
        try:
            os.remove(os.path.join(project_folder, existing_name))
        except OSError:
            pass

    with open(file_path, "wb") as buffer:
        buffer.write(await file.read())

    original_filename = safe_filename


    try:

        if file_path.lower().endswith(".pdf"):
            file_path = _boq_convert_pdf_to_xlsx(file_path)

        file_path = _boq_make_xls_readable(file_path)
        stored_filename = os.path.basename(file_path)

        with pd.ExcelFile(file_path) as excel_file:
            sheet_names = excel_file.sheet_names
        primary_sheet = _boq_choose_primary_sheet(file_path, sheet_names)
    except Exception as exc:
        try:
            if os.path.exists(file_path):
                os.remove(file_path)
        except OSError:
            pass
        raise HTTPException(
            status_code=400,
            detail=(
                "The uploaded BOQ could not be opened as an Excel workbook. "
                f"Original file: {original_filename}. Error: {exc}"
            ),
        )

    return {
        "message": f"BOQ uploaded successfully for {project_id}",
        "filename": original_filename,
        "stored_filename": stored_filename,
        "sheets": sheet_names,
        "boq_sheet": primary_sheet,
    }

@router.get("/boq-sheets/{project_id}")
def get_boq_sheets(project_id: str):

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        if not os.path.exists(project_folder):
            return {"error": "No project folder"}
        return {"error": "No BOQ"}

    filename = files[0]
    file_path = os.path.join(project_folder, filename)

    try:
        with pd.ExcelFile(file_path) as excel:
            sheet_names = excel.sheet_names
        primary_sheet = _boq_choose_primary_sheet(file_path, sheet_names)
    except Exception as exc:
        return {
            "error": f"Could not open BOQ: {exc}",
            "filename": filename,
        }

    return {
        "filename": filename,
        "sheets": sheet_names,
        "boq_sheet": primary_sheet,
    }

@router.get("/boq-sheet/{project_id}/{sheet_name}")
def get_boq_sheet(
    project_id: str,
    sheet_name: str,
    boq_id: str | None = None,
):

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        raise HTTPException(
            status_code=404,
            detail="No BOQ file found"
        )

    if boq_id:
        safe_filename = _boq_safe_filename(boq_id)
        if safe_filename not in files:
            raise HTTPException(
                status_code=404,
                detail="BOQ not found"
            )
    else:

        safe_filename = files[0]

    file_path = os.path.join(project_folder, safe_filename)

    try:
        with pd.ExcelFile(file_path) as excel_file:
            if sheet_name not in excel_file.sheet_names:
                raise HTTPException(
                    status_code=404,
                    detail="Sheet not found"
                )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Could not open BOQ: {exc}"
        )

    df = _boq_read_excel(
        file_path,
        sheet_name=sheet_name,
        header=None
    )

    df = df.dropna(how="all").reset_index(drop=True)

    def attach_metadata(result):
        result = dict(result)
        result["boq_id"] = safe_filename
        result["filename"] = safe_filename
        result["sheet_name"] = sheet_name
        result["rows"] = [
            {
                **row,
                "boq_id": safe_filename,
                "boq_filename": safe_filename,

                "_boq_row_id": f"{safe_filename}::{sheet_name}::{index}",
            }
            for index, row in enumerate(result.get("rows", []))
        ]
        return result

    if sheet_name.lower() == "summary":

        header_row = None

        for i, row in df.iterrows():

            values = [
                str(x).strip().lower()
                for x in row
            ]

            if (
                any("sl" in v for v in values)
                and any("description" in v for v in values)
            ):
                header_row = i
                break

        if header_row is None:
            header_row = 0

        df.columns = df.iloc[header_row]

        df = df.iloc[
            header_row + 1:
        ].reset_index(drop=True)

        df = df.replace(
            [np.inf, -np.inf],
            ""
        )

        df = df.fillna("")

        return attach_metadata({
            "columns": list(df.columns),
            "rows": df.to_dict(
                orient="records"
            )
        })

    elif sheet_name.lower() == "measurement sheet":
        header_row = None
        for i, row in df.iterrows():
            values = [
                str(x).strip().lower()
                for x in row
            ]
            has_sl = any(
                "sl" in v
                for v in values
            )
            has_description = any(
                "description" in v
                for v in values
            )
            has_unit = any(
                "unit" in v
                for v in values
            )
            if (
                has_sl
                and has_description
                and has_unit
            ):
                header_row = i
                break
        if header_row is None:
            header_row = 0
        df.columns = df.iloc[header_row]
        df = df.iloc[
            header_row + 1:
        ].reset_index(drop=True)
        columns = []
        seen = {}
        for col in df.columns:
            col = str(col).strip()
            if col in seen:
                seen[col] += 1
                col = f"{col}_{seen[col]}"
            else:
                seen[col] = 0
            columns.append(col)
        df.columns = columns
        df = df.replace([np.inf, -np.inf], "")
        df = df.fillna("")
        description_col = None
        for col in columns:
            if "description" in col.lower():
                description_col = col
                break
        if description_col:
            total_index = None
            for i, value in enumerate(df[description_col].astype(str)):
                if value.strip().upper() == "TOTAL":
                    total_index = i
                    break
            if total_index is not None:
                df = df.iloc[:total_index]
        return attach_metadata({
            "columns": columns,
            "rows": df.to_dict(
                orient="records"
            )
        })

    parsed = _boq_parse_dataframe(df)
    return attach_metadata(parsed)

@router.get("/used-boq-items/{project_id}")
def get_used_boq_items(project_id: str):
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT DISTINCT gwoi.sl_no, gwoi.boq_row_id
            FROM generated_work_order_items gwoi
            JOIN generated_work_orders gwo
                ON gwoi.generated_work_order_id = gwo.id
            WHERE gwo.project_id = ?
        """, (project_id,))

        rows = cursor.fetchall()
        used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[0] is not None and str(row[0]).strip()
        })
        used_boq_row_ids = sorted({
            str(row[1]).strip()
            for row in rows
            if row[1] is not None and str(row[1]).strip()
        })
        legacy_used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[1] is None and row[0] is not None and str(row[0]).strip()
        })

        return {
            "used_boq_items": used_boq_items,
            "used_boq_row_ids": used_boq_row_ids,
            "legacy_used_boq_items": legacy_used_boq_items
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load used BOQ items: {str(e)}"
        )
    finally:
        conn.close()

@router.delete("/delete-boq/{project_id}")
def delete_boq(project_id: str):
    """Delete the uploaded BOQ Excel file(s) for one project."""

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        raise HTTPException(
            status_code=404,
            detail=f"No BOQ file found for project {project_id}"
        )

    deleted_files = []

    try:
        for filename in files:
            file_path = os.path.join(project_folder, filename)

            if os.path.isfile(file_path):
                os.remove(file_path)
                deleted_files.append(filename)

        try:
            os.rmdir(project_folder)
        except OSError:

            pass

        return {
            "message": f"BOQ deleted successfully for project {project_id}",
            "project_id": project_id,
            "deleted_files": deleted_files
        }

    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete BOQ files: {exc}"
        )
