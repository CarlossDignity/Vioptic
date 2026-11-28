# Renk Optik — Optik Stok & POS ERP

Perakende optik mağazası (**Renk Optik**) için EDM Bilişim UBL-TR e-Fatura XML entegrasyonlu, marka bazlı otomatik fiyatlandırma, termal barkod üretimi, dijital müşteri satış formu (POS), kasa defteri ve denetim kaydı (AuditLog) özellikli tam yığın (Full-Stack) ERP sistemi.

## Teknoloji Yığını
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0 (Async), Pydantic v2, Alembic, PostgreSQL / SQLite
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, HeroUI v3 (`@heroui/react`), Lucide Icons
- **Deploy:** Docker & Docker Compose

## Hızlı Başlangıç (Lokal Geliştirme)


API Dokümantasyonu (Swagger): `http://localhost:8000/docs`


### Docker Compose ile Çalıştırma
```bash
cp .env.example .env
docker compose up --build
```
