# Yapay zekâ sunucusu: kurulum

Sunucu siteyi ve `api/` adreslerini aynı yerden yayınlar, bu yüzden `ai.js` değişmeden çalışır.

| Adres | Ne yapar |
| --- | --- |
| `GET api/status` | `{"ai": true}` anahtar ayarlı, `{"ai": false}` ayarlı değil. Anahtarın geçerli olduğunu denetlemez. |
| `POST api/photo` | `{image, prompt}` alır, Google Gemini'ye iletir, cevabı aynen döndürür. |
| `POST api/layout` | `{image, room, w, l}` alır, çizimdeki mobilya, pencere ve kapıların yerini döndürür. |

Anahtarı hiçbir zaman sohbete, koda veya GitHub'a yazmayın.

## Google anahtarı

1. [Google AI Studio](https://aistudio.google.com/) içinde bir API anahtarı oluşturun.
2. Projede faturalandırmayı açın: görsel modellerinin ücretsiz katmanı yok.
3. Aynı yerden aylık bir harcama sınırı koyun.

## Kendi bilgisayarınızda

[Node.js](https://nodejs.org/) (22 veya üstü) gerekir. Depo klasöründe:

1. `.dev.vars` adında bir dosya oluşturun, içine `GEMINI_API_KEY=` yazıp anahtarınızı ekleyin. Bu dosya `.gitignore` içindedir ve siteden de açılamaz.
2. `npx wrangler@4 dev` çalıştırın.
3. http://localhost:8787 adresini açın. http://localhost:8787/api/status `"ai": true` göstermeli.

## İnternette (Cloudflare Workers)

Sıra önemli: giriş koruması açılmadan anahtarı eklemeyin. Yoksa adresi bilen herkes sizin hesabınızdan görsel üretebilir.

1. Ücretsiz bir [Cloudflare](https://dash.cloudflare.com/) hesabı açın ve depo klasöründe `npx wrangler@4 deploy` çalıştırın.
2. Cloudflare panelinde Workers & Pages > eskiz > Access > "Protect this Worker behind Access" > "All traffic" seçin ve yalnızca izinli e-postaları ekleyin. Bunun için hesapta Zero Trust açık olmalı (50 kullanıcıya kadar ücretsiz).
3. Gizli pencerede siteyi açın, giriş istediğini görün.
4. `npx wrangler@4 secret put GEMINI_API_KEY` çalıştırın ve anahtarı sorulduğunda yapıştırın.
5. Giriş yapıp `api/status` adresinin `"ai": true` gösterdiğini kontrol edin, sonra bir görsel üretin.

GitHub Pages sunucu kodu çalıştıramaz. Oradaki kopya, `api/status` dosyasındaki `{"ai":false}` ile yapay zekâsız çalışmaya devam eder.

## İsteğe bağlı ayarlar

`LAYOUT_MODEL` (varsayılan `gemini-3.8-flash`), `PHOTO_MODEL` (varsayılan `gemini-nano-banana-2.1`) ve `PHOTO_SIZE` (varsayılan `1K`, `2K` daha pahalıdır).
