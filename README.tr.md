# Firefly III MCP Sunucusu ve CLI

[![npm version](https://img.shields.io/npm/v/%40yakupemreyerli%2Ffirefly-mcp)](https://www.npmjs.com/package/@yakupemreyerli/firefly-mcp) [![CI](https://github.com/YakupEmreYerli/mcp-firefly-iii/actions/workflows/ci.yml/badge.svg)](https://github.com/YakupEmreYerli/mcp-firefly-iii/actions/workflows/ci.yml) [![license](https://img.shields.io/npm/l/%40yakupemreyerli%2Ffirefly-mcp)](LICENSE) [![MCP Registry](https://img.shields.io/badge/MCP%20Registry-active-brightgreen)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.YakupEmreYerli%2Fmcp-firefly-iii/versions/latest) [![Glama](https://glama.ai/mcp/servers/YakupEmreYerli/mcp-firefly-iii/badges/score.svg)](https://glama.ai/mcp/servers/@YakupEmreYerli/mcp-firefly-iii)

Kendi [Firefly III](https://www.firefly-iii.org/) örneğinize bir yapay zekâ asistanının erişmesini sağlayan bir MCP sunucusu ve komut satırı aracı — 152 operasyon, 5 yetkilendirilmiş MCP aracı ya da `firefly-cli` komutları olarak; okuma, yazma ve silme hepsini birden yapabilen tek bir araçta değil, ayrı ayrı yetkilendirilen üç ayrı yüzeyde.

> English: [README.md](README.md)

![Firefly III MCP: Firefly III için kendi sunucunda çalışan MCP sunucusu; 152 işlem, yetkisi ayrı ayrı sınırlanmış 5 araç](docs/banner.tr.png)

- *"Geçen ay en çok neye harcadım?"*
- *"Ağustos'taki kategorisiz işlemleri bul, kategori öner."*
- *"Tutarı artan abonelikleri göster."*

Herkes kendi Firefly örneğine, kendi token'ıyla bağlanır — arada barındırılan bir sunucu ya da aktarıcı yoktur.

Resmî [MCP Registry](https://registry.modelcontextprotocol.io/)'de `io.github.YakupEmreYerli/mcp-firefly-iii` adıyla, [Glama](https://glama.ai/mcp/servers/@YakupEmreYerli/mcp-firefly-iii)'da ve Firefly III'ün kendi [üçüncü-parti uygulamalar](https://docs.firefly-iii.org/references/firefly-iii/third-parties/apps/) belgesinde listelidir. Her sürüm etiketli bir commit'ten CI tarafından derlenip yayınlanır; [npm provenance](https://docs.npmjs.com/generating-provenance-statements) tarball'ın bu depodan çıktığını doğrular.

## Demo

https://github.com/user-attachments/assets/d308b2b5-18ef-4275-a4ed-ccdb7f04386f

40 saniyelik demo: Claude Code'da ay sonu. Ekim'i okur, kategorisi olmayan 35 ödemeyi bulur, plan çıkarır, her yazmayı önce `dry_run` ile prova eder, ancak sen onaylayınca yazar ve Firefly III'e yeniden bakar: 0 kaldı. Görünen tüm finansal veriler uydurmadır.

## Özellikler

- **152 değil, 5 meta-tool.** `firefly_query`, `firefly_mutate`, `firefly_destructive`, keşif için de `firefly_list_operations` ve `firefly_get_schema` — tipli bir registry her Firefly ucunu bunların üzerine eşler, modelin araç listesini şişirmek yerine.
- **Aynı paketten bir CLI.** `firefly-cli` aynı operasyonları terminalden çalıştırır; komut çalıştırabilen ajanlar ve betikler için: bağlamda araç kataloğu yerine kısa metin çıktısı, ve her yazma `--confirm` eklenene kadar yalnızca önizlenir.
- **Her yazmada `dry_run`**; gönderilecek isteği — çözülmüş kayıt id'leriyle birlikte — hiç göndermeden döndürür.
- **Toplu yazmalar körlemesine çalışamaz.** Filtreyle çalışan güncellemeler `max_matches` ister ve eksik kalan bir taramayı ilk yazımdan önce reddeder; çok parçalı işlem gruplarını, tutarlarını katlama riskine girmektense tamamen reddeder.
- **Okuma/yazma/silme ayrı ayrı yetkilendirilir ve uygulanır**, yalnızca ilan edilmez — stdio'da Firefly token'ı, HTTP'de OAuth kapsamı ya da sabit token belirler.
- **Gömülü OAuth 2.1 authorization server**: Claude web, Claude mobil ve ChatGPT için ayrı bir Keycloak ya da Authentik kurmaya gerek yok.
- **Docker imajları** (`linux/amd64`/`linux/arm64`) ve araç kataloğunu kodla eşzamanlı tutan kendi kendini denetleyen bir dokümantasyon hattı.
- **Eskidiğini kendisi söyler.** Günde bir kez yeni sürüm var mı diye bakar; varsa bunu bir kez söyler — stderr'e bir satır, bir sonraki cevabın yanına bir cümle. `MCP_UPDATE_CHECK=false` ile kapanır.

## Ön koşullar

- Çalışan bir Firefly III örneği ve bir Personal Access Token (Firefly III → **Options → Profile → OAuth → Create New Personal Access Token**)
- Docker kullanmıyorsanız Node.js 20.6+

## Komut satırı

Aynı paket `firefly-cli` komutunu da kurar: beş araç terminal komutu olarak, MCP bağlantısı tutmak yerine komut çalıştırmayı tercih eden ajanlar ve betikler için. Aynı `FIREFLY_API_URL` ve `FIREFLY_API_TOKEN` değişkenlerini okur; aynı doğrulamadan, önizlemeden ve erişim ayrımından geçer.

```bash
npm install -g @yakupemreyerli/firefly-mcp
firefly-cli ops                                    # bütün operasyonlar, çalıştıran komuta göre
firefly-cli schema transaction create              # parametreleri (* = zorunlu)
firefly-cli query transaction list period=this_month limit=20
firefly-cli mutate bill create name=Rent amount_min=900 amount_max=900 date=2026-12-01 repeat_freq=monthly
firefly-cli destructive transaction delete id=42   # önizleme; silmek için --confirm --destructive
```

Sorgular terminalde kısa metin, çıktı başka bir komuta aktarılırken düz JSON verir. Biçimi `--text` ya da `--json` ile seçebilirsin. Ham yanıt için `--raw` kullan. Yazma işlemi önce önizlenir, uygulamak için `--confirm` gerekir. Silme ve toplu yeniden yazma işlemleri ayrıca `--destructive` ister. Ayrıntılar [komut satırı kılavuzunda](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/cli.md).

## Kullanım

| Yöntem | Taşıma | En uygun olduğu yer |
| --- | --- | --- |
| [`firefly-cli`](#komut-satırı) | terminal | Komut çalıştırabilen ajanlar (Claude Code, Codex), betikler — tutulacak MCP bağlantısı yok |
| [`npx` — stdio](#1-stdio-claude-code-claude-desktop-cursor) | stdio | Claude Code, Claude Desktop, Cursor — en basit kurulum |
| [Sabit token](#2-uzak-http-sabit-token-ile) | HTTP | n8n, otomasyon, tarayıcısız çağıranlar |
| [OAuth](#3-uzak-http-oauth-ile-claude-web-claude-mobil-chatgpt) | HTTP + OAuth | Claude web, Claude mobil, ChatGPT — sabit token tutamazlar |
| [Docker](#4-docker) | HTTP | Kendi sunucunuzda, yukarıdaki iki moddan biriyle |

### 1. stdio (Claude Code, Claude Desktop, Cursor)

[![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-000000?logo=cursor&logoColor=white)](https://cursor.com/install-mcp?name=firefly&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkB5YWt1cGVtcmV5ZXJsaS9maXJlZmx5LW1jcCJdLCJlbnYiOnsiRklSRUZMWV9BUElfVVJMIjoieW91ci1maXJlZmx5LmV4YW1wbGUiLCJGSVJFRkxZX0FQSV9UT0tFTiI6InlvdXItdG9rZW4ifX0%3D) [![Install in VS Code](https://img.shields.io/badge/Install_in-VS_Code-0098FF?logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=firefly&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22firefly_api_url%22%2C%22description%22%3A%22Firefly%20III%20URL%3A%20a%20bare%20domain%2C%20or%20a%20full%20base%20URL%20including%20%2Fapi%2Fv1%22%7D%2C%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22firefly_api_token%22%2C%22description%22%3A%22Firefly%20III%20Personal%20Access%20Token%22%2C%22password%22%3Atrue%7D%5D&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40yakupemreyerli%2Ffirefly-mcp%22%5D%2C%22env%22%3A%7B%22FIREFLY_API_URL%22%3A%22%24%7Binput%3Afirefly_api_url%7D%22%2C%22FIREFLY_API_TOKEN%22%3A%22%24%7Binput%3Afirefly_api_token%7D%22%7D%7D)

Tek tıkla: **Claude Desktop** — [son sürümden](https://github.com/YakupEmreYerli/mcp-firefly-iii/releases/latest) `firefly-mcp-<sürüm>.mcpb` dosyasını indirip açın; Claude Desktop Firefly III adresinizi ve token'ınızı sorar, token'ı sistem anahtar zincirinde saklar. **Cursor** — düğme sunucuyu `your-firefly.example` ve `your-token` yer tutucularıyla kurar; bunları Cursor'ın MCP ayarlarında kendi değerlerinizle değiştirin. **VS Code** — düğme, sunucu ilk açıldığında adresi ve token'ı sorar.

Kurulumu ona bırakın — Firefly III adresinizi ve token'ınızı sorar, gerçekten çalışıp çalışmadıklarını sınar, sonra bulursa Claude Code ve Claude Desktop'ı yapılandırır: `npx -y @yakupemreyerli/firefly-mcp setup`. Başka bir istemci kullanıyorsanız yapıştırmanız için yapılandırmayı ekrana basar.

Elle, Claude Code:

```bash
claude mcp add firefly --env FIREFLY_API_URL=kendi-firefly-adresiniz --env FIREFLY_API_TOKEN=token-degeriniz -- npx -y @yakupemreyerli/firefly-mcp
```

Elle, Claude Desktop / Cursor / diğer istemciler — MCP yapılandırma dosyasına ekleyin:

```json
{
  "mcpServers": {
    "firefly": {
      "command": "npx",
      "args": ["-y", "@yakupemreyerli/firefly-mcp"],
      "env": { "FIREFLY_API_URL": "kendi-firefly-adresiniz", "FIREFLY_API_TOKEN": "token-degeriniz" }
    }
  }
}
```

### 2. Uzak HTTP, sabit token ile

n8n, otomasyon ya da tarayıcı üzerinden OAuth akışı yürütemeyen her çağıran için. `.env` içinde `MCP_HTTP_TOKEN` ayarlayın, sonra `npx -y -p @yakupemreyerli/firefly-mcp firefly-mcp-http` çalıştırın. `/mcp`'ye gelen her istek `Authorization: Bearer <token>` taşımak zorundadır — tek token, tam erişim, bağlantı başına yetki kapsamı yok.

### 3. Uzak HTTP, OAuth ile (Claude web, Claude mobil, ChatGPT)

Bu istemcilerin hiçbiri sabit token tutamaz, hiçbiri yerel bir süreç de başlatamaz — herkese açık bir HTTPS adresine bağlanır ve OAuth beklerler. `MCP_AUTH_PASSWORD` ayarlıyken bu sunucu OAuth 2.1 authorization server'ın *kendisidir*: istemci kaydını, PKCE'yi ve token değişimini kendi yürütür, yani ne Keycloak gerekir, ne Google ile giriş, ne de bir yere kopyalanacak bir token.

**Firefly III'ün yanına kurun.** Firefly III Docker Compose ile çalışıyorsa her şeyi kurulum sihirbazı yazar. Firefly III'ün compose dosyasının bulunduğu klasörde çalıştırın; Docker dışında bir şey gerekmez:

```bash
docker run --rm -it --user "$(id -u):$(id -g)" -v "$PWD":/work:z ghcr.io/yakupemreyerli/mcp-firefly-iii:1.4.0 setup
```

(`:z`, Fedora gibi SELinux kullanan sunucularda container'ın klasöre yazabilmesi içindir; diğer sistemlerde Docker bunu yok sayar.) Sihirbaz bir Firefly III token'ı, sunucunun kendine ait bir adresini (örneğin `mcp.example.com`; Firefly III kendi adresinde kalır) ve HTTPS ters vekilinizin nerede çalıştığını sorar. Sonra kendi compose dosyanıza dokunmadan yanına `compose.firefly-mcp.yml` ve `firefly-mcp.env` (izin 600) dosyalarını yazar, giriş parolasını üretir ve vekilinize eklenecek satırları basar: Caddy, Traefik, Nginx Proxy Manager ya da Cloudflare Tunnel. Sunucuyu başlatıp kontrol edin:

```bash
docker compose -f docker-compose.yml -f compose.firefly-mcp.yml up -d
docker compose -f docker-compose.yml -f compose.firefly-mcp.yml run --rm firefly-mcp doctor
```

`doctor` giriş modunu, herkese açık adresi, girişlerin yeniden başlatmada korunup korunmadığını, sunucunun token'ınızla Firefly III'e ulaşıp ulaşmadığını ve adresin gerçekten bu sunucuya çıkıp çıkmadığını kontrol eder. Her satır `PASS` olmalı. Ev ağının içinden "reachable from outside" satırında `WARN` görürseniz genelde adres ağın içinden kendine dönmüyordur; doğrulamak için telefonda, Wi-Fi kapalıyken `https://mcp.example.com/health` adresini açın.

**İstemciyi bağlayın.**

**Claude (web, Desktop, iOS/Android).** **Settings → Connectors → Add custom connector**, URL `https://mcp.example.com/mcp`. Kimlik doğrulama seçeneklerini tespit edildiği gibi bırakın — Claude sunucuyu yoklayıp desteklediği akışı kendisi seçer. Connector sonrasında giriş yaptığınız her Claude yüzeyinde çalışır, telefon dahil.

**ChatGPT.** Özel connector / MCP ekranında aynı `https://mcp.example.com/mcp` adresini girin ve kimlik doğrulama yöntemi olarak **OAuth**'u seçin.

**Sonra parolayı girin.** Tarayıcıda bir Firefly giriş ekranı açılır; giriş parolasını yazın (`MCP_AUTH_PASSWORD`; kurulum sihirbazı ekrana basar). Karar tümüyle o tek ekrandır — bağlantıya, istemcinin ne istediğine bakılmaksızın üç yetki kapsamının (`firefly:read`, `firefly:write`, `firefly:destructive`) tamamı verilir. İkinci bir onay ekranı yoktur: parolayı elinde tutan kişi zaten o ekrandaki her kutuyu işaretleyebilirdi. Gerçekten yazamayan bir bağlantı vermek istiyorsanız, sunucuya salt-okunur bir Firefly Personal Access Token verin.

Tüm TLS tarifleri ve sorun giderme: [docs/oauth.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/oauth.md) (İngilizce).

#### Elle kurulum

Compose kullanmıyorsanız ya da kendiniz bağlamak istiyorsanız:

**Adım 1 — sunucuya herkese açık bir HTTPS adresi verin.** Ev sunucusu için en kolay yol Cloudflare Tunnel (port yönlendirme yok, sertifika yok); VPS'te Caddy ya da Traefik iş görür. `compose.example.yml` tam bunun için `cloudflare` ve `caddy` profilleriyle gelir. Sonucun `https://mcp.example.com` olduğunu varsayalım.

**Adım 2 — `.env`'i yapılandırın:**

```dotenv
MCP_AUTH_PASSWORD=en-az-12-karakterlik-guclu-bir-parola
MCP_RESOURCE_URL=https://mcp.example.com
MCP_AUTH_STATE_DIR=/data/firefly-mcp-auth
```

`MCP_RESOURCE_URL`, **dışarıdan görünen origin'dir; birebir, yolsuz** — ne içerideki `http://firefly-mcp:3000`, ne de `/mcp` ile biten bağlantı URL'i. Uyuşmazsa token'ın audience kontrolü başarısız olur ve istemci yalnızca "invalid token" der. `MCP_AUTH_STATE_DIR` kalıcı bir volume üzerinde olmalı (`compose.example.yml` birini bağlıyor), yoksa her yeniden başlatma tüm istemcilerin yetkisini iptal eder.

**Adım 3 — başlatın ve doğrulayın:**

```bash
docker compose -f compose.example.yml up -d
curl https://mcp.example.com/health     # {"ok":true,"auth":"oauth-builtin"}
```

`auth` bunun yerine `bearer` diyorsa parola sürece hiç ulaşmamış demektir ve istemci sunucunun OAuth desteklemediğini bildirir. `docker compose -f compose.example.yml run --rm firefly-mcp doctor` bunu ve diğer sık hataları adıyla söyler. Ardından istemciyi yukarıdaki gibi bağlayın.

### 4. Docker

Yukarıdaki iki HTTP modu için de önerilen yol:

```bash
cp .env.example .env    # ihtiyacınız olan moda göre değerleri doldurun
docker compose -f compose.example.yml up -d
```

Hazır imajı kullanmak için `compose.example.yml` içindeki `build: .` yerine `image: ghcr.io/yakupemreyerli/mcp-firefly-iii:1.4.0` yazın; etiket sürümü sabitler, güncellemek için etiketi değiştirin. Compose olmadan tek container: `docker run -d --env-file .env -p 3000:3000 ghcr.io/yakupemreyerli/mcp-firefly-iii:1.4.0`. Yukarıdaki iki kimlik doğrulama modundan biri olmadan başlamaz, ve `/mcp`'nin önünde TLS gerekir — `compose.example.yml` bunun için isteğe bağlı `cloudflare` ve `caddy` profilleri taşır. `/health` açıktır, container probe'ları içindir.

## Yapılandırma

| Değişken | Varsayılan | İşlevi |
| --- | --- | --- |
| `FIREFLY_API_URL` | — | Zorunlu. Yalnızca alan adı, ya da `/api/v1` dahil tam URL. |
| `FIREFLY_API_TOKEN` | — | Zorunlu. Personal Access Token. |
| `FIREFLY_DISABLE_SSL_VERIFY` | `false` | Yalnızca kendinden imzalı sertifikalı yerel örnek için. |
| `MCP_UPDATE_CHECK` | `true` | Günlük yeni sürüm kontrolü. Sunucunun Firefly örneğiniz dışında yaptığı tek istek, ve hiçbir veri taşımaz. |

HTTP ve OAuth modu dahil tüm değişkenler: [docs/configuration.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/configuration.md).

## Araçlar

| Araç | Cevapladığı soru | Risk |
| --- | --- | --- |
| `firefly_query` | Her şeyi oku. Açıklaması kataloğu taşır, seçim ek bir çağrıya mal olmaz. | salt-okunur |
| `firefly_mutate` | Kayıt oluştur veya değiştir. | yazar |
| `firefly_destructive` | Kayıt sil, ya da tek çağrıda çok kaydın bir alanını değiştir. | geri alınamaz |
| `firefly_list_operations` | Bu varlıkla ne yapabilirim? | salt-okunur |
| `firefly_get_schema` | Bu operasyon hangi parametreleri alıyor? | salt-okunur |

Ayrım yalnızca ilan edilmiyor, uygulanıyor — `firefly_query` üzerinden çağrılan bir silme reddedilir, yalnızca `firefly:read` verilmiş bir bağlantı yazan iki aracı hiç görmez. Yanıtlar modele ulaşmadan kırpılır: boş ve null alanlar her zaman düşer, çalıştırma araçlarının hepsi bir `fields` listesi alır — büyük bir işlem listesinde yaklaşık %90 küçülme. Tam referans: [docs/api/operations.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/api/operations.md).

## Hazır istemler (prompts)

İstemcinin istem menüsünde üç hazır iş akışı çıkar. Yazan ikisi her değişikliği önce `dry_run` ile gösterir, filtreyle yazarken `max_matches` sınırı koyar ve siz onaylamadan hiçbir şeyi uygulamaz.

| İstem | Ne yapar |
| --- | --- |
| `month_end_review` | Ayın özetini çıkarır, sonra kategorisiz harcamaları kategorilendirir. |
| `categorise_uncategorised` | Ayın kategorisiz harcamalarına alıcı başına kategori önerir, önizletir, onayınızdan sonra uygular. |
| `budget_summary` | Ayı bir önceki ayla karşılaştırır: gelir, gider, kategoriler, bütçeler. Yalnızca okur. |

Hepsi isteğe bağlı bir `month` alır (`YYYY-MM`, verilmezse geçen ay). Ayrıntı: [docs/prompts.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/prompts.md).

## Güvenlik

Bu sunucu verinizi üçüncü bir tarafa göndermez, ama bağladığınız yapay zekâ istemcisinin veya modelin eline geçen yanıtla ne yapacağını kontrol etmez. Tam tehdit modeli: [SECURITY.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/SECURITY.md). Güvenlik açığı bulduysanız lütfen oradan özel olarak bildirin.

## Dokümantasyon

| Sayfa | İçeriği |
| --- | --- |
| [Quickstart](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/quickstart.md) | Token alma, istemciyi bağlama, ilk denemeler, sorun giderme |
| [Configuration](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/configuration.md) | Tüm ortam değişkenleri, izin politikası, HTTP modu |
| [Remote access with embedded OAuth](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/oauth.md) | Claude web, Claude mobil ve ChatGPT için deploy |
| [MCP Integration](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/integrations.md) | Claude Code, Claude Desktop, Cursor, VS Code, n8n ve uzak HTTP |
| [Prompts](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/prompts.md) | Ay sonu gözden geçirme, kategorilendirme ve bütçe özeti akışları |
| [Command line](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/cli.md) | `firefly-cli`: araçlar terminal komutu olarak, önizleme ve onay |
| [Operations](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/api/operations.md) | 152 operasyonun tamamı, yanıt kırpma, Firefly'ın tuzakları |
| [Analysis Operations](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/api/analysis.md) | `summary.overview`, arama ve sekiz insight ucu |
| [MCP Inspector](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/docs/development/mcp-inspector.md) | Geliştirirken sunucuyu interaktif kurcalama |

Dokümantasyon sayfaları İngilizcedir.

## Geliştirme

```bash
git clone https://github.com/YakupEmreYerli/mcp-firefly-iii.git && cd mcp-firefly-iii
npm install
cp .env.example .env    # kendi örneğinizi girin
npm test                # mock'lu; canlı örneğe hiç dokunmaz
npm run build
npm run check           # .env'deki örneğe salt-okunur bağlantı kontrolü
```

Testler mock'ludur ve ağa hiç çıkmaz. `npm run smoke:live`, `.env`'deki örneğe karşı her okuma operasyonunu gezen bir bakım aracıdır; salt-okunurdur ve yayınlanan pakette yer almaz. Hata bildirimleri ve pull request'ler açığa — [CONTRIBUTING.md](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/CONTRIBUTING.md).

## Lisans

MIT — bkz. [LICENSE](https://github.com/YakupEmreYerli/mcp-firefly-iii/blob/main/LICENSE).

Banner'daki ve `docs/assets/` içindeki alev ve kumbara logosu Firefly III'ün kendi logosudur, bu lisansın kapsamında değildir. [Logo kurallarının](https://docs.firefly-iii.org/explanation/more-information/logo/) izin verdiği gibi Firefly III'ü anmak için kullanılır; bu proje Firefly III'ün yaptığı ya da onayladığı bir proje değildir.
