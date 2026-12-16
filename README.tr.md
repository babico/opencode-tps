# opencode-tps

[![License: WTFPL](https://img.shields.io/badge/license-WTFPL-brightgreen.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-plugin-8b7cf6.svg)](https://opencode.ai/docs/)
[![OpenCode CLI](https://img.shields.io/badge/OpenCode%20CLI-plugin-8b7cf6.svg)](https://opencode.ai/docs/cli/)
[![Tests](https://img.shields.io/badge/tests-22%20passed-success.svg)](#geliştirme)
[![CI](https://github.com/babico/opencode-tps/actions/workflows/ci.yml/badge.svg)](https://github.com/babico/opencode-tps/actions/workflows/ci.yml)

[English](README.md) · **Türkçe**

**terminal UI** ve **OpenCode Desktop** için **canlı TPS** (saniyedeki token), **oturum AVG** ve **ortalama TTFT** (ilk token süresi) gösteren OpenCode plugin'i.

Desktop tarafı, composer'ın yanında OpenCode'un kendi native pill'ini çizer: özel kart yok, ikon yok — sadece OpenCode'un kendi pill stili (arka plan, elevation, 8px radius, 13px/440 yazı).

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

- **Tek native pill**: dikey modda `TPS`, `AVG`, `TTFT` satırları tek pill içinde alt alta; yazılar solda, veriler sağda.
- Dikey pill'de **TPS değeri akış sırasında yeşil**; boştaki değerler normal metin renginde kalır.
- **Dikey** mod: composer'ın **solunda veya sağında**, composer'ın alt kenarına anchor'lı. Yüksekliği composer'ın **88px default yüksekliğiyle aynı**; composer büyüdüğünde pill büyümez ve yukarı kaymaz.
- **Yatay** mod: composer'ın üstündeki pill satırında, shell/subagent aktivite pillerinin yanında sabit genişlikli native görünümlü pill — orijinal yerleşim. Sabit metrik hücreleri ve tabular sayılar, canlı değerler değişirken genişliği sabit tutar.
- Composer'ın yanında yeterince yer kalmadığında (örneğin sağ yan panel açıkken veya pencere darsa), katman **otomatik olarak yatay composer-lane pill'ine** geçer; yer geri geldiğinde dikey moda döner.
- `Taraf` (Side) dikey katmanın kenarını belirler; yatay composer pill'i OpenCode'un arka plan aktivite hizalamasını takip eder.
- **Tıkla ve daralt**: kompakt TPS pill'ine küçülür; tekrar tıkla ve açılır.
- Native OpenCode pill stili: 32px yükseklik (dikey pill için otomatik), 8px radius, raised elevation, 13px/440 yazı, `-0.04px` letter-spacing, dark-mode layer arka planı, hover ve focus durumları.
- Tercihler Desktop plugin global store'unda saklanır (`plugin.opencode-tps.prefs`).
- Yan panel veya pencere boyutu değişince composer'ı takip eder; dikey katmana yer kalmadığında otomatik olarak composer-lane pill'ine geçer.

#### TUI footer

- Terminal UI, prompt footer'ında `TPS … | AVG … | TTFT …` gösterir.

![TUI demo](assets/demo.gif)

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

Paket önceden derlenmiş `gui-experimental.cjs` ve `dist/tui.js` ile gelir; kullanmak için build gerekmez.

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

- OpenCode Desktop 2.4.4+ (2.4.4 ile test edildi)
- TUI part için OpenCode CLI 2.4.6+
- Geliştirme için Bun 1.3+ ve Node 20.19+

### Kullanım

1. Bir prompt gönder ve token akarken composer'ın yanındaki pill'i izle.
2. **Ayarlar → TPS**'ten katmanı aç/kapat, **Dikey/Yatay** ve **Sol/Sağ** seç.
3. Pill'e tıkla: daralt / genişlet.
4. Komut paletinden **Toggle TPS overlay** çalıştır (istersen Ayarlar → Kısayollar'dan kısayol ata).

### Nasıl çalışır

- GUI plugin'i OpenCode V2 server olaylarına abone olur: `session.execution.started`, `session.step.started`, `session.text.delta`, `session.reasoning.delta`, `session.tool.input.started`, `session.tool.called`, `session.step.ended`, `session.step.failed`, `session.execution.succeeded|failed|interrupted` ve `session.deleted`.
- Tamamlanan adımlar server'ın bildirdiği `output + reasoning` token'larını kullanır; canlı TPS, UTF-8 byte tahminiyle akış delta'larını kullanır.
- Tracker `${serverID}\n${sessionID}` ile anahtarlanır; örnekler, istek başlangıçları, mesaj bazlı zamanlamalar, oturum ortalamaları ve son tamamlanan adım saklanır.
- Render güncellemeleri 200 ms throttle edilir; 500 ms'lik tick 5 saniyelik pencereyi yalnızca örnek varken temizler.
- Katman composer elemanına (`[data-component="composer"]`) anchor'lıdır ve `ResizeObserver` ile takip eder.
- GUI bundle'ı `@opencode/plugin/gui/vite` ile üretilen tek CommonJS dosyasıdır; uygulama `@opencode/plugin/gui`, `solid-js`, `solid-js/web` ve `effect` modüllerini sağlar.

### Geliştirme

```sh
npm install
npm --prefix gui install
npm run build          # TUI (dist/tui.js) + GUI (gui-experimental.cjs)
npm run typecheck
npm --prefix gui run typecheck
bun test gui/test/tracker.test.ts gui/test/format.test.ts
bun test --conditions=browser --preload @opentui/solid/preload test/plugin.test.tsx
```

- `bun scripts/build.ts` → `dist/tui.js`
- `npm --prefix gui run build` → `gui-experimental.cjs`
- `npm pack --dry-run` yayınlanacak tarball'ı doğrular.

#### Proje yapısı

```text
index.ts              server plugin girişi (id: opencode-tps)
tui.tsx               TUI part (terminal prompt footer)
dist/tui.js           önceden derlenmiş TUI bundle
gui-experimental.cjs  önceden derlenmiş Desktop GUI bundle
gui/                  GUI build workspace (@opencode/plugin 2.4.4, Vite, Solid, Effect)
gui/src/gui.tsx       GUI plugin: olay tracker'ı, katman, ayarlar, komut
gui/src/tracker.ts    saf TPS/AVG/TTFT tracker'ı
gui/src/format.ts     formatlama yardımcıları
gui/src/rail.css      native OpenCode pill stilleri
gui/assets/           gauge ikonları
test/                 TUI testleri
gui/test/             tracker ve formatter testleri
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
