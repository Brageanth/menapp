-- component-from-text registraba costos que la restricción rechazaba en silencio.
alter table ai_usage_log drop constraint ai_usage_log_feature_check;
alter table ai_usage_log add constraint ai_usage_log_feature_check
  check (feature in ('ocr', 'generate-menu', 'metas-suggestion', 'adjust-component', 'component-from-text'));
