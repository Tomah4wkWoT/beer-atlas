// share.js - turns your map, or the achievements you just earned, into a picture
// and shares it.
//
// On phones (and Windows/Mac browsers that support it) this opens the device's own
// share menu: WhatsApp, Messages, e-mail, Instagram… Browsers that can't share
// pictures save the picture as a PNG file instead, which you can then send yourself.
// Nothing is uploaded anywhere by the app itself.

const SHARE_COLORS = { paper: "#efe4c6", ink: "#4a3520", soft: "#7a6040", gold: "#d9b65a", line: "#d8c59a" };
const SHARE_FONT = '"EB Garamond", Georgia, serif';

const Share = {
  // ---- The "Share map" button -------------------------------------------------
  async map() {
    const btn = document.getElementById("btn-share-map");
    btn.disabled = true;
    try {
      const blob = await this.mapImage();
      await this.send(blob, "beer-atlas-map.png", "My Beer Atlas",
        document.getElementById("stats").textContent || "My Beer Atlas");
    } catch (err) {
      alert(`Could not make the picture: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  },

  // The map as you see it now, in a gold frame with a title and your numbers on top.
  async mapImage() {
    await document.fonts.load(`600 40px ${SHARE_FONT}`);
    const map = BeerMap.map;
    // The map is drawn by the graphics card; the picture can only be copied right
    // after a fresh drawing, so ask for one and copy it the moment it's done.
    const shot = await new Promise((resolve) => {
      map.once("render", () => resolve(map.getCanvas().toDataURL("image/png")));
      map.triggerRepaint();
    });
    const img = await this.loadImage(shot);

    const s = img.width / map.getCanvas().clientWidth || 1; // pixels per screen point
    const pad = 22 * s, frame = 8 * s, band = 92 * s;
    const W = img.width + 2 * (pad + frame);
    const H = img.height + 2 * (pad + frame) + band;
    const { canvas, ctx } = this.newCanvas(W, H);

    // Title band
    ctx.fillStyle = SHARE_COLORS.ink;
    ctx.textAlign = "center";
    ctx.font = `600 ${34 * s}px ${SHARE_FONT}`;
    this.spaced(ctx, "BEER ATLAS", W / 2, pad + 40 * s, 6 * s);
    ctx.fillStyle = SHARE_COLORS.soft;
    ctx.font = `italic ${19 * s}px ${SHARE_FONT}`;
    ctx.fillText(this.statsLine(), W / 2, pad + 72 * s);

    // The map in a gold frame with a thin ink line around it
    const x = pad + frame, y = pad + band + frame;
    ctx.fillStyle = SHARE_COLORS.gold;
    ctx.fillRect(x - frame, y - frame, img.width + 2 * frame, img.height + 2 * frame);
    ctx.strokeStyle = SHARE_COLORS.ink;
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(x - frame, y - frame, img.width + 2 * frame, img.height + 2 * frame);
    ctx.drawImage(img, x, y);
    ctx.strokeRect(x, y, img.width, img.height);
    return this.toBlob(canvas);
  },

  statsLine() {
    const placed = App.placed();
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    return [n(App.beers.length, "beer", "beers"),
            n(new Set(placed.map((b) => b.country)).size, "country", "countries"),
            n(new Set(placed.map((b) => b.rid)).size, "region", "regions") + " discovered"].join(" · ");
  },

  // ---- The "Share" button on the achievement popup -----------------------------
  // items: the achievements shown; box: the popup, whose medal drawings are copied.
  async achievements(items, box) {
    if (!items || !items.length) return;
    try {
      const arts = [...box.querySelectorAll(".pop-art svg")].map((svg) => this.svgWithStyles(svg));
      const blob = await this.achievementImage(items, arts);
      const what = items.length === 1 ? items[0].name : items.map((a) => a.name).join(", ");
      await this.send(blob, "beer-atlas-achievement.png", "Beer Atlas",
        `I just earned ${what} in my Beer Atlas!`);
    } catch (err) {
      alert(`Could not make the picture: ${err.message}`);
    }
  },

  async achievementImage(items, arts) {
    await document.fonts.load(`600 40px ${SHARE_FONT}`);
    const one = items.length === 1;
    const W = 1080, rowH = 190, top = 210;
    const H = one ? 1080 : top + items.length * rowH + 110;
    const { canvas, ctx } = this.newCanvas(W, H);

    // Double ink border, like the popup card
    ctx.strokeStyle = SHARE_COLORS.ink;
    ctx.lineWidth = 6; ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.lineWidth = 2; ctx.strokeRect(38, 38, W - 76, H - 76);

    ctx.textAlign = "center";
    ctx.fillStyle = SHARE_COLORS.soft;
    ctx.font = `600 34px ${SHARE_FONT}`;
    this.spaced(ctx, "BEER ATLAS", W / 2, 110, 6);
    ctx.fillStyle = SHARE_COLORS.ink;
    ctx.font = `600 54px ${SHARE_FONT}`;
    ctx.fillText(one ? "Achievement earned!" : `${items.length} achievements earned!`, W / 2, 175);

    const images = await Promise.all(arts.map((svg) => this.loadImage(this.svgUrl(svg))));
    if (one) {
      this.glow(ctx, W / 2, 520, 260);
      this.drawFit(ctx, images[0], W / 2, 520, 440);
      ctx.fillStyle = SHARE_COLORS.ink;
      ctx.font = `700 64px ${SHARE_FONT}`;
      ctx.fillText(items[0].name, W / 2, 850);
      ctx.fillStyle = SHARE_COLORS.soft;
      ctx.font = `italic 38px ${SHARE_FONT}`;
      ctx.fillText(items[0].text, W / 2, 910);
    } else {
      items.forEach((a, i) => {
        const cy = top + i * rowH + rowH / 2;
        this.glow(ctx, 190, cy, 95);
        if (images[i]) this.drawFit(ctx, images[i], 190, cy, 160);
        ctx.textAlign = "left";
        ctx.fillStyle = SHARE_COLORS.ink;
        ctx.font = `700 46px ${SHARE_FONT}`;
        ctx.fillText(a.name, 320, cy - 4);
        ctx.fillStyle = SHARE_COLORS.soft;
        ctx.font = `italic 32px ${SHARE_FONT}`;
        ctx.fillText(a.text, 320, cy + 42);
        if (i < items.length - 1) {
          ctx.strokeStyle = SHARE_COLORS.line; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(90, cy + rowH / 2); ctx.lineTo(W - 90, cy + rowH / 2); ctx.stroke();
        }
      });
    }
    return this.toBlob(canvas);
  },

  // ---- Sending ------------------------------------------------------------------
  // Opens the device's share menu with the picture, or saves it as a file.
  async send(blob, filename, title, text) {
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title, text });
        return;
      } catch (err) {
        if (err.name === "AbortError") return; // you closed the share menu: fine
        // anything else: fall back to saving the file below
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },

  // ---- Drawing helpers --------------------------------------------------------------
  newCanvas(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w); canvas.height = Math.round(h);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = SHARE_COLORS.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
  },

  // Text with extra space between the letters (like the title in the top bar).
  spaced(ctx, text, x, y, gap) {
    if ("letterSpacing" in ctx) { ctx.letterSpacing = `${gap}px`; ctx.fillText(text, x + gap / 2, y); ctx.letterSpacing = "0px"; }
    else ctx.fillText(text, x, y);
  },

  // A soft gold glow behind a medal, like on screen.
  glow(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r);
    g.addColorStop(0, "rgba(217, 182, 90, 0.55)");
    g.addColorStop(1, "rgba(217, 182, 90, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  },

  // Draws an image centred on (x, y), as large as fits in a size x size square.
  drawFit(ctx, img, x, y, size) {
    const k = size / Math.max(img.width, img.height);
    ctx.drawImage(img, x - (img.width * k) / 2, y - (img.height * k) / 2, img.width * k, img.height * k);
  },

  // The medals get their colours from style.css. A picture made from a drawing
  // can't see style.css, so copy each part's colours into the drawing itself.
  svgWithStyles(svg) {
    const PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
                   "stroke-dasharray", "opacity", "font-family", "font-size", "font-weight", "text-anchor"];
    const copy = svg.cloneNode(true);
    const from = [svg, ...svg.querySelectorAll("*")];
    const to = [copy, ...copy.querySelectorAll("*")];
    from.forEach((el, i) => {
      const cs = getComputedStyle(el);
      to[i].setAttribute("style", PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";"));
    });
    // Draw it large and sharp
    const box = svg.viewBox.baseVal;
    const scale = 600 / Math.max(box.width, box.height);
    copy.setAttribute("width", box.width * scale);
    copy.setAttribute("height", box.height * scale);
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return copy;
  },

  svgUrl(svg) {
    return URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  },

  loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("a drawing could not be loaded"));
      img.src = src;
    });
  },

  toBlob(canvas) {
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("the picture could not be made"))), "image/png"));
  },
};
