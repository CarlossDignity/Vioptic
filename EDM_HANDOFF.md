# Vioptic ERP — Oturum Devir & EDM Entegrasyon Notları

Bu doküman, Windows oturumunda tamamlanan geliştirmeleri ve Mac cihazında canlı EDM e-Fatura testine geçerken izlenecek adımları özetler.

---

## 1. Bu Oturumda Tamamlananlar

### A. Günlük Kasa Defteri & Optik Cam Düzenleme
- `backend/app/schemas/sale.py` ve `backend/app/api/endpoints/sales.py`: `PATCH /api/v1/sales/{sale_id}` endpoint'ine `lens_info` güncellemesi ve denetim kaydı (AuditLog) eklendi.
- `frontend/src/components/OpticalPosForm.tsx`:
  - **Cam** ve **Cam Fiyatı** ayrı sütunlara alındı ve satır içi düzenlenebilir (`Düzenle` → `Kaydet`) hale getirildi.
  - Sağda sürekli yer kaplayan takvim, tarih seçicinin altından açılan **popover takvime** çevrildi.
  - `Form No` ve `Tarih / Saat`, tek kompakt **`Form / Saat`** sütununda birleştirildi; yatay kaydırma (`horizontal scroll`) tamamen kaldırıldı.
  - Tablonun altına **`Günlük Toplam`** dip toplam satırı eklendi (üstteki mükerrer özet kartları kaldırıldı).

### B. Şube Sayfaları (Atakum Şube & Meydan Şube)
- `frontend/src/atelier/AtelierDashboards.tsx` ve `frontend/src/components/BranchLedgerDashboard.tsx`:
  - Şube bazlı sayfalarda **Aylık Kasa Defteri** (`xl:col-span-5`) ve **Günlük Kasa Defteri** (`xl:col-span-7`) yan yana yerleştirildi.
  - Sol taraftaki aylık tablodan herhangi bir güne tıklandığında sağdaki günlük işlem detayı o güne güncelleniyor.

### C. Marka & Tedarikçi Ekranı Yenilemesi
- `frontend/src/pages/SuppliersBrandsPage.tsx`:
  - Üst üste yığılı kartlar kaldırılıp tek bir 4 sekmeli temiz çalışma alanına (**01 · Markalar**, **02 · Tedarikçiler**, **03 · Optik Camlar**, **04 · Eşleştirme**) dönüştürüldü.

### D. EDM Bilişim e-Fatura SOAP Entegrasyonu (Çalışıyor & Test Edildi)
- `backend/app/services/edm_ubl.py`: Gerçek async `EDMSoapClient` (`LoginRequest` → `GetInvoiceRequest` → `LogoutRequest`) yazıldı.
  - **Doğrulanan EDM kuralları:**
    - `READ_INCLUDED=true` gönderilirken `START_DATE` / `END_DATE` zorunlu.
    - `HEADER_ONLY=Y` iken maksimum tarih aralığı 4 ay; istemci daha uzun aralıkları otomatik 90 günlük dilimlere böler.
    - `HEADER_ONLY=N` + `INVOICE_CONTENT_TYPE=XML` ile dönen Base64 (veya ZIP) içerik çözülüp doğrudan `parse_ubl_tr_invoice()` ile ayrıştırılır.
    - **Salt-okunur güvenlik:** `MarkInvoice` kesinlikle çağrılmaz; EDM portalındaki okundu/onay durumlarına dokunulmaz.
- `backend/app/api/endpoints/invoices.py` & `backend/app/schemas/invoice.py`:
  - `GET /api/v1/invoices/edm/status` — Bağlı ortam (`TEST` / `LIVE`), endpoint ve kullanıcı bilgisi.
  - `POST /api/v1/invoices/edm/preview` — Seçilen tarih aralığındaki gelen/giden EDM faturalarını listeler ve `already_imported` bilgisini döner.
  - `POST /api/v1/invoices/edm/import-uuids` — Seçilen faturaların tam XML'ini çekip güvenli biçimde **Taslak (`DRAFT`)** olarak aktarır (`auto_approve=False` varsayılan).
- `frontend/src/pages/InvoicesPage.tsx` & `frontend/src/services/api.ts`:
  - **Faturalar** ekranına **`EDM'den Çek`** butonu ve önizleme/aktarma penceresi eklendi.
  - Test ortamında (`test.edmbilisim.com.tr`) `Login` (`HTTP 200`), gelen fatura listeleme (`HTTP 200`), tam UBL-TR XML indirme ve ayrıştırma uçtan uca doğrulandı.

---

## 2. Mac'e Geçince Yapılacaklar (Canlı EDM Testi)

### Adım 1: Son değişiklikleri çek
```bash
git pull origin main
```

### Adım 2: `backend/.env` dosyasını canlı EDM bilgileriyle oluştur / güncelle
> `.env` dosyası `.gitignore` içinde olduğu için GitHub'a yüklenmez; Mac'te manuel oluşturulmalıdır (`backend/.env.example` şablonunu kopyalayabilirsin).

**Canlı Ortam için `backend/.env`:**
```env
EDM_SOAP_WSDL_URL=https://portal2.edmbilisim.com.tr/EFaturaEDM/EFaturaEDM.svc
EDM_USERNAME=<MUSTERI_CANLI_EDM_KULLANICI_ADI>
EDM_PASSWORD=<MUSTERI_CANLI_EDM_SIFRESI>
```

*(Not: EDM'nin mail ile verdiği test kullanıcısı yalnızca test ortamında (`https://test.edmbilisim.com.tr/EFaturaEDM21ea/EFaturaEDM.svc`) çalışır. Canlı ortamda müşterinin kendi EDM Portal kullanıcı adı/şifresi veya EDM Portal → Kullanıcı Yönetimi üzerinden Vioptic için açılan web servis alt kullanıcısı kullanılmalıdır.)*

### Adım 3: Backend ve Frontend'i çalıştır
`frontend/vite.config.ts` proxy'si **`8001`** portuna yönlenir:
```bash
# Terminal 1 — Backend (port 8001)
cd backend
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8001

# Terminal 2 — Frontend (port 5173)
cd frontend
npm run dev
```

### Adım 4: Canlı Fatura Çekme Testi (Güvenli / Salt-Okunur)
1. Tarayıcıda `http://localhost:5173` → **Faturalar** → **`EDM'den Çek`** butonuna tıkla.
2. Üstte **`CANLI ORTAM`** rozetini ve gelen gerçek tedarikçi faturalarını gör.
3. Örnek 1 adet gözlük/optik tedarikçi faturasında **`Taslak Aktar`** butonuna bas.
4. Açılan Taslak faturada şu alanları kontrol et:
   - Tedarikçi VKN / Ünvan doğru okunmuş mu?
   - Marka, Kategori (`Güneş` / `Optik` / `Cam` / `Kontakt Lens`), Model, Renk, Ekartman ayrıştırması gerçek faturada ne kadar isabetli?
   - İskonto, KDV, Net Alış ve Önerilen Satış Fiyatı doğru hesaplanmış mı?
5. Gerçek tedarikçi XML'inde eksik veya özel format gören alanlar varsa, o faturanın XML yapısına göre `backend/app/services/edm_ubl.py` parser'ını ince ayar yap.

---

## 3. Sonraki Planlanan Adımlar
- [ ] Gerçek canlı tedarikçi faturalarıyla (Luxottica, Safilo, Marcolin, optik cam tedarikçileri vb.) UBL-TR parser doğrulaması ve ince ayar.
- [ ] **Ayarlar → EDM Entegrasyonu** arayüzü: Müşteri/şube bazlı EDM kullanıcı adı, şifre ve Test/Canlı seçimini `.env` yerine doğrudan arayüzden yönetme + **"Bağlantıyı Test Et"** butonu.
- [ ] İsteğe bağlı: Günlük/periyodik otomatik fatura kontrolü ve toplu çoklu seçimle aktarma.
- [ ] İleride: Satıştan EDM üzerinden otomatik **e-Fatura / e-Arşiv** kesme (`SendInvoice`).
