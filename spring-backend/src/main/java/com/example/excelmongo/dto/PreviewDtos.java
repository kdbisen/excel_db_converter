package com.example.excelmongo.dto;

import java.util.List;
import java.util.Map;

public class PreviewDtos {
  public static class SheetPreview {
    public String sheet;
    public List<String> headers;
    public int totalRows;
    public List<Map<String, Object>> previewRows;
  }

  public static class PreviewResponse {
    public String filename;
    public List<SheetPreview> sheets;
  }

  public static class CommitSummary {
    public long upsertedCount;
    public long modifiedCount;
    public long deletedCount;
    public long totalRows;
  }

  public static class CommitResponse {
    public boolean success;
    public String message;
    public CommitSummary summary;
  }
}


