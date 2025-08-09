package com.example.excelmongo.service;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.NumberToTextConverter;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
public class ExcelService {
  public Map<String, List<Map<String, Object>>> parseAllSheets(InputStream is, String filename) throws Exception {
    String lower = filename != null ? filename.toLowerCase() : "";
    if (lower.endsWith(".csv")) {
      return parseCsv(is);
    }
    try (Workbook wb = WorkbookFactory.create(is)) {
      Map<String, List<Map<String, Object>>> out = new LinkedHashMap<>();
      for (int i = 0; i < wb.getNumberOfSheets(); i++) {
        Sheet sheet = wb.getSheetAt(i);
        if (sheet == null) continue;
        List<Map<String, Object>> rows = parseSheet(sheet);
        out.put(sheet.getSheetName(), rows);
      }
      return out;
    }
  }

  private Map<String, List<Map<String, Object>>> parseCsv(InputStream is) throws IOException {
    List<Map<String, Object>> rows = new ArrayList<>();
    try (Reader reader = new InputStreamReader(is, StandardCharsets.UTF_8);
         CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).build().parse(reader)) {
      for (CSVRecord rec : parser) {
        Map<String, Object> obj = new LinkedHashMap<>();
        for (String h : parser.getHeaderNames()) {
          obj.put(h, rec.get(h));
        }
        rows.add(obj);
      }
    }
    Map<String, List<Map<String, Object>>> out = new LinkedHashMap<>();
    out.put("Sheet1", rows);
    return out;
  }

  private List<Map<String, Object>> parseSheet(Sheet sheet) {
    List<Map<String, Object>> rows = new ArrayList<>();
    Iterator<Row> it = sheet.iterator();
    if (!it.hasNext()) return rows;
    Row headerRow = it.next();
    List<String> headers = new ArrayList<>();
    for (int c = 0; c < headerRow.getLastCellNum(); c++) {
      Cell cell = headerRow.getCell(c, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
      headers.add(cell != null ? cell.toString().trim() : ("col_" + c));
    }
    while (it.hasNext()) {
      Row row = it.next();
      Map<String, Object> obj = new LinkedHashMap<>();
      boolean allEmpty = true;
      for (int c = 0; c < headers.size(); c++) {
        Cell cell = row.getCell(c, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
        Object val = readCellValue(cell);
        if (val != null && !"".equals(val)) allEmpty = false;
        obj.put(headers.get(c), val);
      }
      if (!allEmpty) rows.add(obj);
    }
    return rows;
  }

  private Object readCellValue(Cell cell) {
    if (cell == null) return null;
    switch (cell.getCellType()) {
      case STRING:
        return cell.getStringCellValue();
      case BOOLEAN:
        return cell.getBooleanCellValue();
      case NUMERIC:
        if (DateUtil.isCellDateFormatted(cell)) {
          return cell.getDateCellValue();
        }
        return NumberToTextConverter.toText(cell.getNumericCellValue());
      case FORMULA:
        return cell.getCellFormula();
      case BLANK:
      case _NONE:
      case ERROR:
      default:
        return null;
    }
  }
}


