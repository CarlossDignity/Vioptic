# Renk Optik — Optik Stok & POS ERP

Perakende optik mağazası (**Renk Optik**) için EDM Bilişim UBL-TR e-Fatura XML entegrasyonlu, marka bazlı otomatik fiyatlandırma, termal barkod üretimi, dijital müşteri satış formu (POS), kasa defteri ve denetim kaydı (AuditLog) özellikli tam yığın (Full-Stack) ERP sistemi.

## Teknoloji Yığını
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0 (Async), Pydantic v2, Alembic, PostgreSQL / SQLite
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, HeroUI v3 (`@heroui/react`), Lucide Icons
- **Deploy:** Docker & Docker Compose

## Hızlı Başlangıç (Lokal Geliştirme)

### Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

API Dokümantasyonu (Swagger): `http://localhost:8000/docs`

### Varsayılan Başlangıç Hesapları (`seed.py`)
- **Yönetici (ADMIN):** `admin` / `Admin123!`
- **Mağaza Personeli (STAFF):** `personel` / `Personel123!`

### Docker Compose ile Çalıştırma
```bash
cp .env.example .env
docker compose up --build
```
