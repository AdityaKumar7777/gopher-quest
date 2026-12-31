// Original pixel artwork. Draw at sprite resolution and upscale without smoothing.
export function draw(canvas: HTMLCanvasElement, portrait = false) {
  const c = canvas.getContext('2d')!
  const r = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    for (let dy = -h; dy <= h; dy++) {
      const dx = Math.round(w * Math.sqrt(1 - (dy / (h + 0.2)) ** 2))
      r(x - dx, y + dy, dx * 2 + 1, 1, color)
    }
  }
  const glow = (x: number, y: number, radius: number, color: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, radius)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  const ink = '#091527',
    blue = '#44ddf1',
    shadow = '#158ab4',
    cream = '#ffdb99'
  function gopher() {
    // Ears and face
    for (const x of [-17, 17]) {
      oval(x, -8, 6, 6, ink)
      oval(x, -8, 4, 4, blue)
      oval(x, -8, 2, 2, '#f4846c')
    }
    oval(0, 0, 20, 17, ink)
    oval(0, 1, 18, 16, shadow)
    oval(-1, -1, 17, 14, blue)
    r(-8, -15, 12, 1, '#adfffa')
    r(-11, -14, 6, 1, '#9effff')
    for (const x of [-9, 7]) {
      oval(x, -2, 7, 8, ink)
      oval(x, -2, 6, 7, '#fffbe7')
      oval(x - 1, -1, 3, 4, ink)
      r(x - 3, -4, 2, 2, '#fff')
      r(x - 3, 7, 4, 2, '#ff9b80')
    }
    oval(-1, 9, 7, 5, ink)
    oval(-1, 9, 6, 4, cream)
    r(-5, 9, 8, 7, ink)
    r(-4, 10, 6, 5, '#fffbe7')
    r(-2, 10, 1, 5, '#dbb992')
    oval(-1, 6, 4, 2, ink)
    r(-3, 5, 3, 1, '#495467')
  }
  if (portrait) {
    c.translate(24, 18)
    gopher()
    return
  }
  let state = 3141
  const rand = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  const sky = c.createLinearGradient(0, 0, 0, 72)
  sky.addColorStop(0, '#10183f')
  sky.addColorStop(0.46, '#365395')
  sky.addColorStop(0.8, '#8374bb')
  sky.addColorStop(1, '#ed9f9e')
  c.fillStyle = sky
  c.fillRect(0, 0, 650, 100)
  for (let i = 0; i < 175; i++) {
    const x = rand() * 650,
      y = rand() * 48
    r(x, y, 1, 1, '#addfff')
    if (i % 13 === 0) {
      glow(x, y, 5, '#76d5ff80')
      r(x - 1, y, 3, 1, '#d4eaff')
      r(x, y - 1, 1, 3, '#d4eaff')
    }
  }
  glow(386, 22, 42, '#62caff70')
  oval(386, 22, 10, 10, '#abdbff')
  oval(386, 21, 9, 9, '#fffbd9')
  r(380, 22, 3, 2, '#f1eec4')
  r(387, 15, 3, 2, '#f1eec4')
  for (let i = 0; i < 40; i++) {
    const x = rand() * 650,
      y = 21 + rand() * 30
    r(x, y, 6 + rand() * 24, 1, '#afb6ff42')
    r(x + 5, y - 1, rand() * 9, 1, '#aabfff35')
  }
  // Snow-capped peaks
  for (const [x, y, w] of [
    [310, 24, 50],
    [410, 36, 63],
    [360, 31, 67],
    [338, 19, 66],
    [524, 23, 61],
    [455, 33, 52],
  ]) {
    for (let i = 0; i < w; i++) {
      const a = i * (1 + rand() * 0.1),
        b = Math.floor(i * 0.38)
      r(x - a, y + i, a + b + 1, 1, i < 8 ? '#99b9f3' : '#455d9e')
      r(x + b, y + i, a - b + 1, 1, i < 9 ? '#577aca' : '#2e417e')
      if (i > 3 && i < 18) r(x - a + 4, y + i, rand() * 5, 1, '#7c99d4')
    }
  }
  function pine(x: number, y: number, h: number, color: string, light: string) {
    r(x - 1, y - h, 2, h, color)
    for (let j = 0; j < 6; j++) {
      const k = Math.floor(h * (0.14 + j * 0.042))
      for (let i = 0; i < k; i++) {
        const w = Math.floor((i + 1) * 0.57 + rand() * 1.7)
        const yy = y - h + j * h * 0.113 + i
        r(x - w, yy, 2 * w + 1, 1, color)
        if (rand() > 0.5) r(x - w, yy, w * 0.4 + 1, 1, light)
        if (rand() > 0.72) r(x + w, yy, 1, 3, color)
      }
    }
  }
  for (let x = 0; x < 650; x += 4) pine(x, 70, 15 + rand() * 18, '#243d70', '#385887')
  r(0, 64, 650, 36, '#163255')
  for (let x = 0; x < 660; x += 9) pine(x, 76, 17 + rand() * 31, '#102b4b', '#14516a')
  for (const x of [220, 260, 283, 312, 423, 442, 459, 526, 562, 580, 605, 632, 647])
    pine(x, 85, 42 + rand() * 62, '#081c33', '#0c3a4a')
  // Grassy bank, footpath and blades
  for (let x = 0; x < 650; x++) {
    const y = 72 + Math.floor(2 * Math.sin(x / 16) + rand() * 2)
    r(x, y, 1, 100 - y, '#0a1629')
    r(x, y, 1, 1 + rand() * 3, '#12716c')
  }
  oval(490, 83, 101, 9, '#173348')
  oval(496, 84, 77, 7, '#393045')
  for (let i = 0; i < 820; i++) {
    const x = rand() * 650,
      y = 73 + rand() * 27
    r(x, y, 1 + rand() * 4, 1, rand() > 0.5 ? '#1b4551' : '#081729')
    if (y > 90 || x < 405 || x > 570) r(x, y - 2, 1, rand() * 4, '#15605d')
  }
  // Canvas tent, lit from inside
  for (let i = 0; i < 34; i++) {
    const w = Math.round(i * 0.7),
      y = 44 + i
    r(542 - w, y, w * 2 + 39, 1, '#0c1528')
    r(544 + w, y, 34, 1, '#b54d35')
    r(544 + w, y, 27, 1, '#dc6736')
    r(544 + w, y, 15, 1, '#ee8336')
    r(543 - w, y, w * 2 + 1, 1, '#ffbc52')
    r(543 - w, y, 2, 1, '#ffe680')
    if (i > 5) r(543 - w * 0.64, y, w * 1.28, 1, '#63232d')
    if (i > 8) r(543 - w * 0.49, y, w, 1, '#321b31')
    r(544 + w, y, 1, 1, '#ffe789')
  }
  r(542, 42, 37, 2, '#ffca63')
  for (let i = 0; i < 38; i++) {
    r(539 - i, 44 + i, 1, 1, '#aa8163')
    r(578 + i, 44 + i, 1, 1, '#af7859')
  }
  for (const x of [502, 614]) r(x, 78, 2, 5, '#ffc586')
  for (const x of [290, 606, 637]) pine(x, 97, 105, '#061225', '#0b3341')
  // Seated explorer with scarf and paws
  c.save()
  c.translate(484, 47)
  oval(0, 36, 24, 3, '#091222')
  oval(3, 22, 18, 15, ink)
  oval(3, 22, 16, 13, shadow)
  oval(-1, 22, 13, 12, blue)
  oval(-2, 26, 10, 9, '#9af7ed')
  for (const x of [-13, 10]) {
    oval(x, 32, 6, 5, ink)
    oval(x, 32, 4, 3, cream)
  }
  oval(0, 14, 19, 6, ink)
  oval(0, 14, 17, 4, '#d5452c')
  r(-14, 14, 26, 2, '#ff8d32')
  r(14, 14, 6, 11, '#fc582a')
  r(18, 20, 5, 7, '#ff8127')
  gopher()
  oval(11, 23, 5, 4, ink)
  oval(11, 23, 4, 3, blue)
  oval(-16, 22, 5, 4, ink)
  oval(-16, 22, 4, 3, cream)
  for (let i = 0; i < 25; i++) r(-15 - i, 23 - i * 0.51, 1, 2, '#ca874b')
  r(-43, 7, 6, 6, '#fba65c')
  r(-43, 7, 6, 4, '#fffad7')
  c.restore()
  // Campfire with stacked logs, sparks and reflected amber light
  glow(434, 77, 43, '#ff7c205e')
  oval(434, 84, 23, 3, '#201628')
  for (let i = -13; i <= 13; i++) {
    for (const slope of [-0.19, 0.19]) {
      r(434 + i, 81 + i * slope, 1, 5, '#4b2332')
      r(434 + i, 80 + i * slope, 1, 2, '#c66232')
    }
  }
  for (const x of [421, 447]) {
    oval(x, 85, 3, 2, '#9c4724')
    r(x - 1, 84, 2, 2, '#ffb441')
  }
  glow(434, 70, 24, '#ff5400ad')
  for (const [x, h, w, color] of [
    [434, 26, 9, '#ff4a17'],
    [441, 15, 4, '#ff5210'],
    [425, 18, 4, '#ff7711'],
    [433, 21, 7, '#ffaf13'],
    [438, 13, 4, '#ffd524'],
    [434, 12, 5, '#fff69b'],
  ] as const) {
    for (let i = 0; i < h; i++) {
      const b = ((w * Math.sin(((Math.PI * i) / h) * 0.84) * i) / h) * 1.45
      r(Number(x) + Math.sin(i * 0.38) * 1.5 - b, 80 - Number(h) + i, b * 2 + 1, 1, String(color))
    }
  }
  for (let i = 0; i < 85; i++) {
    const x = i < 18 ? 419 + rand() * 24 : rand() * 650,
      y = i < 18 ? 35 + rand() * 26 : 45 + rand() * 52
    glow(x, y, 4, '#ffac2480')
    r(x, y, 1, 1, '#ffdc5f')
  }
}
