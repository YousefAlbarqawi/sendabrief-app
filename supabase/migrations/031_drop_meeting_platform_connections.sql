-- Removes the Zoom/Google Meet OAuth integration added in
-- 030_meeting_platform_connections.sql. Meeting-based SOP creation is now
-- paste-transcript / upload-recording only.

drop table if exists meeting_platform_connections;
drop type if exists meeting_platform;
