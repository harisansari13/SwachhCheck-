"""
Database configuration, hardened connection pool, and session management.
"""
import os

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
        pool_size=5,
        max_overflow=10,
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
    """Create all tables defined in the ORM metadata and ensure required columns exist."""
    from app import models  # noqa: F401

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
