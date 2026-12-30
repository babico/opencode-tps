# opencode-tps

[![License: WTFPL](https://img.shields.io/badge/license-WTFPL-brightgreen.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-plugin-8b7cf6.svg)](https://opencode.ai/docs/)
[![OpenCode CLI](https://img.shields.io/badge/OpenCode%20CLI-plugin-8b7cf6.svg)](https://opencode.ai/docs/cli/)
[![Tests](https://img.shields.io/badge/tests-35%20passed-success.svg)](#geliştirme)
[![CI](https://github.com/babico/opencode-tps/actions/workflows/ci.yml/badge.svg)](https://github.com/babico/opencode-tps/actions/workflows/ci.yml)

[English](README.md) · **Türkçe**

**terminal UI** ve **OpenCode Desktop** için **canlı TPS** (saniyedeki token), **oturum AVG** ve **ortalama TTFT** (ilk token süresi) gösteren OpenCode plugin'i.

Desktop tarafı composer'ın yanında çizer: dikey modda prompt ile aynı yükseklik ve 10px radius'a sahip özel Rune yüzeyi, yatay modda OpenCode'un kendi native composer pill'i.

![Composer yanında TPS katmanı](assets/screenshot-overlay.png)

> Ekran görüntüleri gerçek OpenCode Desktop penceresinden alınmıştır; kişisel bilgiler ve sağlayıcı/model adları bulanıklaştırılmıştır.

### Özellikler

#### Canlı metrikler

- **Canlı TPS**: 5 saniyelik pencere, 1.5 saniyelik bayatlık eşiği; token akarken güncellenir.
- **Oturum AVG**: tamamlanan adımlardan birikir (aktif akış süresinde output + reasoning token).
- **Ortalama TTFT**: her adımın kendi istek başlangıcından ilk yanıtına kadar ölçülür.
- Tool-call adımları son tool çağrısında biter; başarısız veya kesilen adımlar ortalamalara hiç girmez.
- UTF-8 metni doğru saymak için byte tabanlı token tahmini (`TextEncoder`).

#### Desktop GUI katmanı

- **Tek kompakt pill**: dikey modda `TPS`, `AVG`, `TTFT` satırları tek yüzey içinde alt alta; yazılar solda, veriler sağda.
- Dikey pill'de **TPS değeri akış sırasında yeşil**; boştaki değerler normal metin renginde kalır.
- **Dikey** mod: ortalanmış composer kolonunun **8px dışında** durur (ayara göre sol veya sağ), composer'ın üst ve alt kenarlarıyla hizalanır. Yüksekliği Rune 2.6.4 prompt yüksekliğiyle (**89px**) ve radius'u prompt ile (**10px**) aynıdır; composer büyüdüğünde pill yüksekliği sabit kalır.
- **Yatay** mod: composer'ın üstündeki pill satırında, shell/subagent aktivite pillerinin yanında OpenCode'un native composer pill'i — orijinal yerleşim. Etiketi sabit bir ondalıklı değerler kullanır; böylece canlı değerler güncellenirken genişlik değişimi en aza iner.
- Composer'ın yanında yeterince yer kalmadığında (dar pencere, yan panel açıkken veya pencere **976px**'ten darsa), katman **otomatik olarak yatay composer-lane pill'ine** geçer; yer geri geldiğinde dikey moda döner.
- `Taraf` (Side) dikey katmanın kenarını belirler; yatay composer pill'i OpenCode'un arka plan aktivite hizalamasını takip eder.
- **Tıkla ve daralt**: kompakt TPS pill'ine küçülür; tekrar tıkla ve açılır.
- Dikey stil: prompt ile aynı surface dolgusu, ince koyu `bg-base` hairline border, raised elevation, 10px radius, 13px tabular değerler, hover/press durumları ve klavye focus'u; daraltılmış yükseklik 32px. Yatay mod host'un native 32px composer pill'ini kullanır.
- Tercihler Desktop plugin global store'unda saklanır (`plugin.opencode-tps.prefs`).
- Yalnızca chat ekranı açıkken görünür (Ayarlar ve diğer ekranlarda gizlenir); henüz metrik yokken `-` yer tutucularıyla görünür kalır.
- Rune 2.6.4'ün ortalanmış 720pt composer kolonuna `composer.before` slotu ile hizalanır ve pencere boyut değişimlerine tepki verir; dikey katmana yer kalmadığında composer-lane pill'ine geçer.

#### TUI footer

- Terminal UI, prompt footer'ında `TPS … | AVG … | TTFT …` gösterir.

![TUI demo](https://raw.githubusercontent.com/babico/opencode-tps/main/assets/demo.gif)

#### Ayarlar ve komutlar

- **Ayarlar → TPS**: TPS katmanını göster, Yön (`Dikey` / `Yatay`), Taraf (`Sol` / `Sağ`).
- Komut paleti: **Toggle TPS overlay** (varsayılan kısayol yok; Ayarlar → Kısayollar'dan atayabilirsin).
- Pill'e tıklamak daraltma durumunu değiştirir.

| Ayar | Varsayılan | Değerler |
|---|---|---|
| `enabled` | `true` | Katmanı göster/gizle |
| `layout` | `vertical` | `vertical`, `horizontal` |
| `side` | `right` | `left`, `right` |
| `collapsed` | `false` | Pill'e tıklayarak değiştirilir |

### Kurulum

Paket `dist/tui.js` ve `gui/` plugin klasörünü (`plugin.toml` + CommonJS kaynak, Desktop doğrudan yükler) ile gelir; kullanmak için build gerekmez.

#### 1. npm (önerilen)

npm registry üzerinden kurup global config'e OpenCode'un paket-plugin CLI'ı ile ekle:

```sh
opencode plugin add @babico/opencode-tps
```

GitHub'dan doğrudan npm'in Git paket specifier'ı ile de kurabilirsin:

```sh
opencode plugin add github:babico/opencode-tps
```

Veya global OpenCode config klasöründe npm ile manuel kur:

```sh
cd ~/.config/opencode
npm install @babico/opencode-tps
```

Sonra `~/.config/opencode/opencode.json(c)` içindeki `plugins` dizisine `"@babico/opencode-tps"` ekle:

```jsonc
{
  "plugins": [
    "@babico/opencode-tps"
  ]
}
```

OpenCode Desktop GUI plugin'lerini global `opencode.json(c)` üzerinden okur; CLI/TUI tarafı da aynı plugin kaydından yüklenir (pakette server part, TUI part ve GUI part birlikte var).

#### 2. Global plugins klasörüne kopyala

```sh
git clone https://github.com/babico/opencode-tps.git \
  ~/.config/opencode/plugins/opencode-tps
```

OpenCode Desktop global plugins klasörünü tarar ve plugin'i otomatik yükler.

#### 3. Alternatif: herhangi bir dizinden yükle

```sh
git clone https://github.com/babico/opencode-tps.git \
  ~/Projects/opencode-tps
```

`~/.config/opencode/opencode.json(c)` içindeki `plugins` dizisine mutlak yolu ekle:

```jsonc
{
  "plugins": [
    "/home/USER/Projects/opencode-tps"
  ]
}
```

Sadece TUI için yerel kurulumda aynı yol `~/.config/opencode/cli.json` içine de eklenebilir.

Config değişiklikleri OpenCode tarafından canlı izlenir; genelde restart gerekmez.

#### Gereksinimler

- OpenCode Desktop 2.6.4+ (GUI contract 1.22; Rune 2.6.4 ve 2.7.0 ile test edildi)
- TUI part için OpenCode CLI 2.4.6+
- Geliştirme için Bun 1.3+ ve Node 20.19+

### Kullanım

1. Bir prompt gönder ve token akarken composer'ın yanındaki pill'i izle.
2. **Ayarlar → TPS**'ten katmanı aç/kapat, **Dikey/Yatay** ve **Sol/Sağ** seç.
3. Pill'e tıkla: daralt / genişlet.
4. Komut paletinden **Toggle TPS overlay** çalıştır (istersen Ayarlar → Kısayollar'dan kısayol ata).

### Nasıl çalışır

- GUI plugin'i OpenCode V2 server olaylarına abone olur: `session.execution.started`, `session.step.started`, `session.text.delta`, `session.reasoning.delta`, `session.tool.input.started`, `session.tool.input.delta`, `session.tool.called`, `session.step.ended`, `session.step.failed`, `session.execution.succeeded|failed|interrupted` ve `session.deleted`. Local pencereler bağlı tüm server'ları dinler; remote Rune 2.7.0 pencereleri yalnızca aktif server'a abone olur.
- Tamamlanan adımlar server'ın bildirdiği `output + reasoning` token'larını kullanır; kullanım bilgisi yoksa tracker text/reasoning/tool-input delta'larından byte tahminine düşer. Token bildirilmeyen tool-only adımlarda da TTFT kaydedilir. Canlı TPS, UTF-8 byte tahminiyle akış delta'larını kullanır.
- Tracker `${serverID}\n${sessionID}` ile anahtarlanır; örnekler, istek başlangıçları, mesaj bazlı zamanlamalar, oturum ortalamaları ve son tamamlanan adım saklanır.
- Render güncellemeleri 200 ms throttle edilir; 500 ms'lik tick 5 saniyelik pencereyi yalnızca örnek varken temizler.
- Dikey katman Rune 2.6.4'ün `composer.before` slotunda çizilir; ortalanmış 720pt composer kolonunun 8px dışında (ayara göre sol veya sağ) durur, composer'ın 89px yüksekliği ve 10px radius'u ile hizalanır. Zamanlayıcı veya polling olmadan Ayarlar ve diğer chat dışı ekranlarda otomatik gizlenir, flicker olmadan görünür kalır. Pencere daraldığında, yan bölge açıkken ya da pencere 976px'ten darsa native composer pill'ine geri düşer.
- GUI part bir `plugin.toml` klasörüdür (`gui/init.js`, `gui/events.js`, `gui/layout.js`, `gui/tracker.js`, `gui/format.js`, `gui/locales/`, `gui/icons/`); Desktop kaynağı doğrudan yükler, uygulama `@opencode/plugin` ve `@opencode/ui` modüllerini çalışırken sağlar.

### Geliştirme

```sh
npm install
npm run build          # TUI (dist/tui.js) + GUI sözdizimi kontrolü
npm run typecheck
npm run typecheck:gui  # checkJs ile @opencode/plugin/gui-experimental tipleri
npm run test:gui       # tracker, format, layout ve olay abonelik birim testleri
npm test               # tüm 35 test (GUI, TUI ve runtime paketleme)
```

- `bun scripts/build.ts` → `dist/tui.js`
- `npm run build:gui` GUI klasörünü sözdizimi açısından kontrol eder (`gui/init.js`, `gui/events.js`, `gui/layout.js`, `gui/tracker.js`, `gui/format.js`); Desktop kaynağı doğrudan yükler, derlenecek bir şey yok.
- `npm run typecheck:gui` → GUI JavaScript kaynaklarını (`checkJs: true`) `@opencode/plugin/gui-experimental` tiplerine karşı kontrol eder.
- `npm pack --dry-run` yayınlanacak tarball'ı doğrular.

#### Proje yapısı

```text
index.ts              server plugin girişi (id: opencode-tps)
tui.tsx               TUI part (terminal prompt footer)
dist/tui.js           önceden derlenmiş TUI bundle
gui/plugin.toml       Desktop GUI manifesti (contract 1.22)
gui/init.js           GUI window half: katman, composer pill, ayarlar, komut
gui/events.js         local/remote güvenli oturum olayı abonelik yardımcısı
gui/layout.js         saf dikey/pill yerleşim yardımcıları ve geometri sabitleri
gui/tracker.js        saf TPS/AVG/TTFT tracker'ı
gui/format.js         formatlama yardımcıları
gui/globals.d.ts      checkJs için TextEncoder tanımı
gui/locales/          GUI çevirileri (en, tr)
gui/icons/            GUI ikonları
test/                 TUI ve runtime paketleme testleri
gui/test/             tracker, formatter, layout ve olay abonelik testleri
assets/               README ekran görüntüleri ve demo
```

#### Saklanan ayarlar

| Store | İçerik |
|---|---|
| `prefs` (`plugin.opencode-tps.prefs`) | `enabled` (`true`), `layout` (`vertical`), `side` (`right`), `collapsed` (`false`) |

### Katkılar

- [Tarquinen/oc-tps](https://github.com/Tarquinen/oc-tps) fork'u (TUI plugin).
- Desktop GUI part, native pill katmanı, ayarlar, testler ve paketleme: [babico](https://github.com/babico).

### Lisans

[WTFPL](LICENSE)
