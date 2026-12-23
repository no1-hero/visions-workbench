CREATE TABLE unit_change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  action TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER log_unit_created AFTER INSERT ON pages WHEN NEW.kind = 'unit'
BEGIN
  INSERT INTO unit_change_log (slug, action) VALUES (NEW.slug, 'saved');
END;
--> statement-breakpoint
CREATE TRIGGER log_unit_edited AFTER UPDATE ON pages WHEN NEW.kind = 'unit'
BEGIN
  INSERT INTO unit_change_log (slug, action) VALUES (NEW.slug, 'edited');
END;
--> statement-breakpoint
CREATE TRIGGER log_unit_deleted AFTER DELETE ON pages WHEN OLD.kind = 'unit'
BEGIN
  INSERT INTO unit_change_log (slug, action) SELECT OLD.slug, 'deleted' WHERE OLD.slug NOT IN (SELECT slug FROM hidden_catalog_units);
END;
--> statement-breakpoint
CREATE TRIGGER log_catalog_unit_hidden AFTER INSERT ON hidden_catalog_units
BEGIN
  INSERT INTO unit_change_log (slug, action) VALUES (NEW.slug, 'hidden');
END;
