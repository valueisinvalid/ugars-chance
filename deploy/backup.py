"""Consistent, verified snapshots of the live reader database, including WAL."""
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timezone, timedelta
from pathlib import Path


def backup(source, target, days=14):
    if not source.is_file() or not source.stat().st_size:
        raise RuntimeError("Missing or empty database")
    target.mkdir(parents=True, exist_ok=True, mode=0o700)
    now = datetime.now(timezone.utc)
    filename = target / now.strftime("library-%Y%m%dT%H%M%S%fZ.sqlite")
    with tempfile.TemporaryDirectory(dir=target) as tmp:
        path = Path(tmp) / "copy.sqlite"
        with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as src:
            with closing(sqlite3.connect(path)) as dst:
                src.backup(dst, pages=256)
                dst.execute("PRAGMA journal_mode=DELETE")
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as restored:
            if restored.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("Invalid SQLite backup")
            if restored.execute("PRAGMA foreign_key_check").fetchone():
                raise RuntimeError("Broken foreign keys")
            for table in ("users", "sessions", "records"):
                restored.execute(f"SELECT 1 FROM {table} LIMIT 1")
        path.chmod(0o600)
        os.replace(path, filename)
    cutoff = (now - timedelta(days=days)).timestamp()
    for old in target.glob("library-????????T????????????Z.sqlite"):
        if old.is_file() and old.stat().st_mtime < cutoff:
            old.unlink()
    return filename


if __name__ == "__main__":
    os.umask(0o077)
    print(backup(Path(os.getenv("APP_DATA_DIR", "/var/lib/ugars-chance/data")) / "library.sqlite",
                 Path(os.getenv("BACKUP_DIR", "/var/backups/ugars-chance")).resolve()))
