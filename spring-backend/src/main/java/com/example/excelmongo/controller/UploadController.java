package com.example.excelmongo.controller;

import com.example.excelmongo.dto.PreviewDtos.PreviewResponse;
import com.example.excelmongo.dto.PreviewDtos.SheetPreview;
import com.example.excelmongo.dto.PreviewDtos.CommitResponse;
import com.example.excelmongo.dto.PreviewDtos.CommitSummary;
import com.example.excelmongo.service.DynamicMongoService;
import com.example.excelmongo.service.ExcelService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;

@RestController
@RequestMapping("/api")
public class UploadController {
  private final ExcelService excelService;
  private final DynamicMongoService mongoService;
  private final MongoTemplate mongoTemplate;

  @Autowired
  public UploadController(ExcelService excelService, DynamicMongoService mongoService, MongoTemplate mongoTemplate) {
    this.excelService = excelService;
    this.mongoService = mongoService;
    this.mongoTemplate = mongoTemplate;
  }

  @PostMapping(value = "/upload/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public PreviewResponse preview(@RequestPart("file") MultipartFile file) throws Exception {
    Map<String, List<Map<String, Object>>> bySheet = excelService.parseAllSheets(file.getInputStream(), file.getOriginalFilename());
    PreviewResponse resp = new PreviewResponse();
    resp.filename = file.getOriginalFilename();
    resp.sheets = new ArrayList<>();
    for (Map.Entry<String, List<Map<String, Object>>> e : bySheet.entrySet()) {
      SheetPreview sp = new SheetPreview();
      sp.sheet = e.getKey();
      var rows = e.getValue();
      sp.totalRows = rows.size();
      sp.headers = rows.isEmpty() ? List.of() : new ArrayList<>(rows.get(0).keySet());
      sp.previewRows = rows.subList(0, Math.min(20, rows.size()));
      resp.sheets.add(sp);
    }
    return resp;
  }

  @PostMapping(value = "/upload/commit", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public CommitResponse commit(
    @RequestPart("file") MultipartFile file,
    @RequestParam(name = "uniqueKey", defaultValue = "id") String uniqueKey,
    @RequestParam(name = "deleteMissing", defaultValue = "false") boolean deleteMissing
  ) throws Exception {
    Map<String, List<Map<String, Object>>> bySheet = excelService.parseAllSheets(file.getInputStream(), file.getOriginalFilename());
    long totalRows = 0;
    long totalUpserted = 0;
    long totalModified = 0;
    long totalDeleted = 0;
    for (Map.Entry<String, List<Map<String, Object>>> e : bySheet.entrySet()) {
      String sheet = e.getKey();
      List<Map<String, Object>> rows = e.getValue();
      totalRows += rows.size();
      String collection = DynamicMongoService.collectionNameFromSheet(sheet);
      var counts = mongoService.upsertRows(collection, uniqueKey, rows);
      totalUpserted += counts.upserted();
      totalModified += counts.modified();
      if (deleteMissing) {
        List<Object> ids = new ArrayList<>();
        for (Map<String, Object> r : rows) {
          Object idVal = r.get(uniqueKey);
          if (idVal != null) ids.add(idVal);
        }
        totalDeleted += mongoService.deleteMissing(collection, uniqueKey, ids);
      }
    }
    CommitSummary summary = new CommitSummary();
    summary.upsertedCount = totalUpserted;
    summary.modifiedCount = totalModified;
    summary.deletedCount = totalDeleted;
    summary.totalRows = totalRows;

    CommitResponse resp = new CommitResponse();
    resp.success = true;
    resp.message = "Commit processed";
    resp.summary = summary;
    return resp;
  }
}


