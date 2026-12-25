/* First screen: pick a role, then a name. */
(function () {
  let role = null;
  const last = store.get('pd-last') || {};
  $('install').hidden = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  for (const b of document.querySelectorAll('[data-role]')) b.onclick = () => {
    role = b.dataset.role;
    const player = role === 'player';
    $('roleTitle').textContent = player ? 'Join as a player' : 'Run the table';
    $('name').value = (player ? last.name : store.get('pd-dealer')) || '';
    $('room').value = last.room || '';
    $('codeLabel').hidden = !player;
    $('room').required = player;
    $('roles').hidden = true; $('details').hidden = false;
    $('name').focus();
  };
  $('back').onclick = () => { $('details').hidden = true; $('roles').hidden = false; };
  $('start').onsubmit = e => {
    e.preventDefault();
    const name = $('name').value.trim(), room = $('room').value.trim().toUpperCase();
    if (!role || !name || (role === 'player' && !room)) return;
    if (role === 'dealer') { store.set('pd-dealer', name); location.href = 'table.html'; }
    else { store.set('pd-last', { name, room }); location.href = 'play.html?room=' + encodeURIComponent(room); }
  };
})();
