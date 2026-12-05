import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ParkIQ API"
    app_version: str = "1.0.0"
    database_url: str = ""
    postgres_url: str = ""
    jwt_secret: str = "parkiq-dev-jwt-secret-replace-in-prod-9f8e7d6c5b4a"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 720
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://localhost:8080"
    gemini_api_key: str = ""
    openai_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def resolved_database_url(self) -> str:
        raw = (
            self.database_url
            or self.postgres_url
            or os.getenv("DATABASE_URL")
            or os.getenv("POSTGRES_URL")
            or "postgresql+psycopg://parkiq:parkiq_dev_2026@127.0.0.1:5433/parkiq"
        ).strip()
        if raw.startswith("postgres://"):
            raw = "postgresql+psycopg://" + raw[len("postgres://") :]
        elif raw.startswith("postgresql://") and "+psycopg" not in raw:
            raw = "postgresql+psycopg://" + raw[len("postgresql://") :]
        return raw

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
