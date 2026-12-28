/* Movement for the rarest looks: Mythic art glows, Exclusive and crown art cycles colour, floats and throws sparks. */
(function () {
  const tier = id => /-(mythic\d*|wheel|derby|grand|admiral)$/.test(id) ? 'mythic' : /-(exclusive|crown)$/.test(id) ? 'top' : '';
  const COUNT = { mythic: 2, top: 7 }, SPOTS = [[.12, .18], [.86, .22], [.5, .04], [.2, .82], [.8, .78], [.97, .52], [.03, .5]];
  function dress(markup, id) {
    const rank = tier(id || '');
    if (!rank || !markup) return markup;
    return markup.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, one => {
      const box = /viewBox="([^"]+)"/.exec(one);
      if (!box) return one;
      const [x, y, w, h] = box[1].split(/\s+/).map(Number), size = Math.min(w, h) * (rank === 'top' ? .11 : .08);
      const sparks = SPOTS.slice(0, COUNT[rank]).map(([fx, fy], i) => {
        const cx = x + fx * w, cy = y + fy * h, s = size, t = s * .22;
        return `<path class="sparkle" style="animation-delay:-${i * 230}ms" fill="${i % 2 ? '#fff' : '#ffe27a'}" d="M${cx} ${cy - s}L${cx + t} ${cy - t}L${cx + s} ${cy}L${cx + t} ${cy + t}L${cx} ${cy + s}L${cx - t} ${cy + t}L${cx - s} ${cy}L${cx - t} ${cy - t}Z"/>`;
      }).join('');
      /* Screens are redrawn often, so each picture starts where the clock says it should be. */
      const at = typeof performance !== 'undefined' ? -Math.round(performance.now() % 6000) : 0;
      return one.replace('<svg', `<svg style="--t0:${at}ms"`).replace(/class="([^"]*)"/, `class="$1 looks-${rank}"`).replace(/<\/svg>$/, sparks + '</svg>');
    });
  }
  const wrap = (name, idOf) => { const draw = Art[name]; Art[name] = (...args) => dress(draw(...args), idOf(args)); };
  wrap('ball', a => a[0]);
  wrap('piece', a => a[0]);
  wrap('ship', a => a[0]);
  wrap('horse', a => a[1]);
})();
