-- The Settings model list moved to the 5.6 models; carry a saved 5.5 choice over.
UPDATE settings SET value_json = '"claude-opus-5-6"' WHERE key = 'model' AND value_json = '"claude-opus-5-5"';
UPDATE settings SET value_json = '"claude-sonnet-5-6"' WHERE key = 'model' AND value_json = '"claude-sonnet-5-5"';
