import hashlib
import json
import sqlite3
from config import DATABASE_PATH

class ResultCache:
    def __init__(self, path=None):
        self.path = path or DATABASE_PATH
        with sqlite3.connect(self.path) as conn:
            conn.execute('''
                CREATE TABLE IF NOT EXISTS results (
                    cache_key TEXT PRIMARY KEY,
                    model_version TEXT NOT NULL,
                    result_json TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            ''')

    @staticmethod
    def exact_hash(data: bytes) -> str:
        return hashlib.sha256(data).hexdigest()

    def get(self, cache_key, model_version):
        with sqlite3.connect(self.path) as conn:
            row = conn.execute(
                "SELECT result_json FROM results WHERE cache_key=? AND model_version=?",
                (cache_key, model_version)
            ).fetchone()
        return json.loads(row[0]) if row else None

    def put(self, cache_key, model_version, result):
        with sqlite3.connect(self.path) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO results(cache_key, model_version, result_json) VALUES (?, ?, ?)",
                (cache_key, model_version, json.dumps(result))
            )
