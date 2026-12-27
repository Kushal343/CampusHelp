-- Preserve earlier academic content while limiting the live board and its alerts.
CREATE VIEW academic_connections AS
SELECT * FROM academic_posts WHERE kind IN ('partner', 'project');
