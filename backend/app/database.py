"""
Database configuration, high-concurrency connection pool, and startup auto-seeder.
"""
import os
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

DATABASE_URL: str = os.getenv("DATABASE_URL", "")

# Normalize the URL scheme for SQLAlchemy compatibility
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

# Strip Supabase PgBouncer-specific query parameter (`?pgbouncer=true`) unsupported by psycopg2
if DATABASE_URL.startswith("postgresql+psycopg2://") and "pgbouncer=" in DATABASE_URL:
    parsed = urlparse(DATABASE_URL)
    filtered_qs = [(k, v) for k, v in parse_qsl(parsed.query) if k.lower() != "pgbouncer"]
    DATABASE_URL = urlunparse(parsed._replace(query=urlencode(filtered_qs)))

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
    )
else:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=15,
        max_overflow=25,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """FastAPI dependency that yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all tables, migrate legacy columns safely, and seed demo municipal tax records."""
    from app import models  # noqa: F401
    from app.services.tax_service import seed_tax_accounts_if_empty

    Base.metadata.create_all(bind=engine)

    # Safely add Phase 2 columns if migrating an existing Phase 1 table
    inspector = inspect(engine)
    if "complaints" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("complaints")}
        migrations = {
            "landmark_notes": "ALTER TABLE complaints ADD COLUMN landmark_notes TEXT",
            "admin_notes": "ALTER TABLE complaints ADD COLUMN admin_notes TEXT",
        }
        with engine.begin() as conn:
            for col_name, ddl in migrations.items():
                if col_name not in existing_cols:
                    conn.execute(text(ddl))

    # Idempotently seed 8 realistic municipal household tax accounts if empty
    db = SessionLocal()
    try:
        seed_tax_accounts_if_empty(db)
    finally:
        db.close()
