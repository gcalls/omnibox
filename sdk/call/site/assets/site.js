// Landing page: language, code snippets with the current host, versions and changelog from versions.json.
(function () {
  const I = window.I18N;
  const $ = (s) => document.querySelector(s);
  const base = new URL('./', location.href).href; // …/call/
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let data = { latest: null, versions: [] };

  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1200);
  }

  function copy(text) {
    navigator.clipboard.writeText(text).then(() => toast(I.t('copied')));
  }

  function snippets() {
    const v = data.latest ? `${data.latest}/` : '';
    $('#cdn-snippet').textContent = `<script src="${base}${v}sdk-callpack.js"></script>`;
    $('#start-snippet').textContent = `<script src="${base}${v}sdk-callpack.js"></script>
<script>
  const phone = new Callpack({
    sip: {
      uri: 'sip:101@pbx.example.com',
      password: '••••••',
      sockets: ['wss://pbx.example.com:7443'],
    },
    storage: { type: 'pouchdb' },          // optional: null | 'pouchdb' | 'firestore' | adapter
  });

  phone.on('registered', () => console.log('ready'));
  phone.on('incoming', () => phone.answer());
  phone.on('calllog', (record) => console.log(record));

  phone.start().then(() => phone.call('0900000000'));
</script>`;
    $('#storage-snippet').textContent = `storage: {
  type: 'firestore',
  firebaseConfig: { apiKey: '…', authDomain: '…', projectId: '…', appId: '…' },
  collection: \`tenants/\${tenantId}/calllogs\`,
  getCustomToken: () => fetch('/firebase-token').then((r) => r.text()),   // optional
}

const recent = await phone.listCalllogs({ limit: 20 });
const missed = await phone.findCalllogs({ direction: 'incoming', status: 'missed' });`;
  }

  function versions() {
    const body = $('#versions-body');
    const list = data.versions.filter((v) => v.zip);
    if (!list.length) {
      body.innerHTML = `<tr><td colspan="4" class="muted">${esc(I.t('versions.empty'))}</td></tr>`;
      return;
    }
    body.innerHTML = list
      .map((v) => {
        const cdn = `${base}${v.version}/sdk-callpack.js`;
        const latest = v.version === data.latest ? `<span class="tag">${esc(I.t('versions.latest'))}</span>` : '';
        const size = v.bytes ? ` <span class="muted">(${(v.bytes / 1024).toFixed(0)} KB)</span>` : '';
        return `<tr>
          <td><strong>${esc(v.version)}</strong>${latest}</td>
          <td>${esc(v.date || '')}</td>
          <td><code>${esc(cdn)}</code> <button class="btn small" data-copy-text="${esc(`<script src="${cdn}"></script>`)}">${esc(I.t('copy'))}</button></td>
          <td><a href="${esc(v.zip)}" download>sdk-call-${esc(v.version)}.zip</a>${size}</td>
        </tr>`;
      })
      .join('');
    const first = list.find((v) => v.version === data.latest) || list[0];
    $('#download-latest').href = first.zip;
  }

  function changelog() {
    $('#changelog-body').innerHTML = data.versions
      .map((v) => {
        const sections = Object.entries(v.notes || {})
          .map(([title, items]) => `<h4>${esc(title)}</h4><ul>${items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`)
          .join('');
        return `<h3>${esc(v.version)} <span class="muted" style="font-size:14px;font-weight:400">${esc(v.date || '')}</span></h3>${sections}`;
      })
      .join('');
  }

  // `code` and **bold** from the markdown changelog
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  function render() {
    snippets();
    versions();
    changelog();
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-copy],[data-copy-text]');
    if (!target) return;
    copy(target.dataset.copyText || $(target.dataset.copy).textContent);
  });
  document.addEventListener('i18n', render);

  I.mount($('#lang'));
  I.apply();
  fetch('versions.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : data))
    .then((json) => {
      data = json;
      if (json.latest) $('#badge-version').textContent = `v${json.latest}`;
      if (json.libraries) $('#badge-jssip').textContent = json.libraries.jssip;
      render();
    })
    .catch(render);
})();
