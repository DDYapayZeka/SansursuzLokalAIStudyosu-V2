# Güvenlik Politikası / Security Policy

> 🇹🇷 [Türkçe](#türkçe) | 🇬🇧 [English](#english)

---

## Türkçe

**Sansürsüz Lokal AI Stüdyosu - DD:YZ V2** projesinde kullanıcı gizliliği ve yerel sunucu güvenliği (varsayılan `127.0.0.1` dinleme, `Host` ve cross-site/CORS korumaları, güvenli dosya yolu doğrulaması) en yüksek önceliğimizdir.

### Desteklenen Sürümler

Güvenlik güncellemeleri yalnızca en güncel `main` dalı (`version.json` ile takip edilen güncel sürüm) için sağlanır:

| Sürüm / Dal | Destek Durumu |
| :--- | :---: |
| `main` (en güncel V2 sürümü) | ✅ Destekleniyor |
| Eski / güncellenmemiş sürümler | ❌ Desteklenmiyor |

### Güvenlik Açığı Nasıl Bildirilir?

Bir güvenlik açığı tespit ederseniz, lütfen **herkese açık bir GitHub Issue veya Pull Request AÇMAYIN**. Bunun yerine aşağıdaki özel bildirim kanallarından birini kullanın:

1. **GitHub Private Vulnerability Reporting (Önerilen):**  
   Deponun **Security → Advisories → Report a vulnerability** sayfası üzerinden doğrudan gizli bildirim oluşturabilirsiniz:  
   `https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2/security/advisories/new`
2. **E-posta ile Bildirim:**  
   **[divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)** adresine konu satırına `[SECURITY][V2]` ekleyerek ulaşabilirsiniz.

### Bildiriminizde Neler Yer Almalı?

* Açığın türü (ör. komut enjeksiyonu, yol geçişi / path traversal, `LISTEN_HOST`/`ALLOWED_HOSTS` veya CORS atlatma, yerel sunucu uç noktası, Python/Node bağımlılık zafiyeti)
* Etkilenen dosya, betik veya modül
* Yeniden oluşturma adımları veya minimal kavram kanıtı (*PoC*)
* Olası etki ve varsa önerilen düzeltme

### Yanıt Süreci

* Bildiriminiz genellikle **48 saat** içinde teyit edilir.
* İnceleme ve yama süreci boyunca bilgilendirilirsiniz; düzeltme yayımlandıktan sonra (isterseniz isminizle atıf yapılarak) kamuya duyurulur.

---

## English

User privacy and local server security (default `127.0.0.1` binding, `Host` header and cross-site/CORS protections, safe path validation) are top priorities for **Uncensored Local AI Studio - DD:YZ V2**.

### Supported Versions

Security patches are provided for the latest `main` branch (tracked via `version.json`):

| Version / Branch | Supported |
| :--- | :---: |
| `main` (latest V2 release) | ✅ Supported |
| Older / unpatched snapshots | ❌ Not Supported |

### Reporting a Vulnerability

If you discover a security vulnerability, please **DO NOT open a public GitHub Issue or Pull Request**. Report it privately via one of the following channels:

1. **GitHub Private Vulnerability Reporting (Recommended):**  
   Submit a private advisory at **Security → Advisories → Report a vulnerability**:  
   `https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2/security/advisories/new`
2. **Email:**  
   Send details to **[divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)** with `[SECURITY][V2]` in the subject line.

### What to Include

* Vulnerability type (e.g., command injection, path traversal, `LISTEN_HOST`/`ALLOWED_HOSTS` or CORS bypass, local API exposure, vulnerable Node/Python runtime or dependency)
* Affected files, scripts, or studio module
* Step-by-step reproduction instructions or a minimal PoC
* Potential impact and any suggested mitigation

### Response Timeline

* We aim to acknowledge receipt within **48 hours**.
* We will keep you updated throughout investigation and remediation, and coordinate responsible disclosure once fixed.
