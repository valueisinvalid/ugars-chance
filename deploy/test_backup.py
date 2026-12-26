import os
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path
from backup import backup

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    src, dest = root / "library.sqlite", root / "backups"
    with closing(sqlite3.connect(src)) as live:
        live.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE users(id TEXT PRIMARY KEY);
        CREATE TABLE sessions(token TEXT);
        CREATE TABLE records(owner TEXT REFERENCES users(id),payload TEXT);
        INSERT INTO users VALUES ('test');
        INSERT INTO records VALUES ('test','çalışma');
        """)
        assert (root / "library.sqlite-wal").stat().st_size
        snapshot = backup(src, dest)
        live.execute("DELETE FROM records")
        live.commit()
        with closing(sqlite3.connect(snapshot)) as restored:
            assert restored.execute("SELECT * FROM records").fetchall() == [('test','çalışma')]
        assert snapshot.stat().st_mode & 0o777 == 0o600
        os.utime(snapshot, (1, 1))
        live.execute("DROP TABLE sessions")
        live.commit()
        try:
            backup(src, dest)
        except sqlite3.OperationalError:
            pass
        else:
            raise AssertionError("Invalid database accepted")
        assert list(dest.iterdir()) == [snapshot]
        live.execute("CREATE TABLE sessions(token TEXT)")
        current = backup(src, dest)
        assert list(dest.iterdir()) == [current]
print("WAL backup, restore, permissions, failed backup and retention passed")
