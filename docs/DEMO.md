# Presentation demo: QR labels, local network and tunnel

Fast Up puts a QR label on 5 machines (B-014, C-003, CT-002, M-008, V-006). Scanning one opens the public machine page `/m/<code>`: status, stop duration, open work orders and maintenance dates, with no login. From there, **Reportar una falla** signs in and opens the fault form with that machine already selected.

Use demo data only. The demo accounts share a public password (`FastUp-Demo-2026!`), so anyone who can reach the server can sign in.

## Choose how phones reach the laptop

| | Local network (`npm run demo:lan`) | HTTPS tunnel |
| --- | --- | --- |
| Machine pages on phones | Yes | Yes |
| Sign in and report a fault on phones | **No**: the encrypted local copy needs HTTPS | Yes |
| Needs internet | No, only the same Wi-Fi | Yes |
| Address | Stable while the laptop keeps its IP | Changes on every run (quick tunnel) |

Browsers allow the app's encryption (WebCrypto) and offline mode only on HTTPS or `localhost`. On `http://192.168.x.x` the machine pages work because they need no scripts, but signing in does not. Use the tunnel if the demo includes reporting a fault from a phone.

## Option A: local network

1. Connect the laptop and the phones to the same Wi-Fi. Some guest or university networks isolate devices; if a phone can't open the page, use a phone hotspot instead.
2. Run:

   ```powershell
   npm run demo:lan
   ```

   It prints the address, for example `http://192.168.1.20:3030`, and the matching QR command. Windows may ask to allow Node.js through the firewall on private networks: allow it.
3. Print the labels (next section) with that address.

## Option B: HTTPS tunnel (Cloudflare quick tunnel)

1. Install `cloudflared` once (on Windows: `winget install --id Cloudflare.cloudflared`). It is a separate tool; Fast Up does not install it.
2. In one terminal, start the tunnel and copy the `https://….trycloudflare.com` address it prints:

   ```powershell
   cloudflared tunnel --url http://localhost:3030
   ```

3. In a second terminal, start Fast Up with that address:

   ```powershell
   npm run demo -- --origin https://example.trycloudflare.com
   ```

   This sets `PUBLIC_ORIGIN` and secure cookies. Use the `https://` address on the laptop too: `http://localhost:3030` will refuse sign-ins in this mode.
4. Print the labels with the tunnel address. A quick tunnel gets a new address each time, so reprint the labels after restarting it.
5. Stop both terminals (Ctrl+C) after the presentation.

## Print the QR labels

```powershell
npm run qr -- http://192.168.1.20:3030
```

This writes `qr/B-014.png` … `qr/V-006.png` and `qr/imprimir.html`. Open `imprimir.html`, print on A4 at 100 % (no "fit to page") and cut along the dashed lines. Other machines: `--codes INY-002,ETQ-001`. Another folder: `--out <folder>`.

## Presentation-day checklist

- [ ] Fresh demo data the same morning: `npm run demo -- --reset` (or `npm run demo:lan -- --reset`, or with `--origin` for the tunnel). The previous data is kept as `data-previous-<date>`.
- [ ] Laptop charged; the server terminal stays open (and the tunnel terminal, for option B).
- [ ] Address decided and labels printed with **that** address.
- [ ] Scan each of the 5 labels with a phone before sticking them on: each opens its machine page.
- [ ] C-003 shows *Equipo detenido* with about 9 days; B-014 shows *Operativa con atención*.
- [ ] Option B only: from a phone, **Reportar una falla** → sign in as `operator@fastup.local` → the form shows the machine.
- [ ] Rehearse with the step-by-step script in [PRESENTACION.md](PRESENTACION.md), then reset again before presenting (rehearsing advances the codes).
