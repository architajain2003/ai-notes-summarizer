const $ = (id) => document.getElementById(id);

const byFormData = async (url, formData) => {
  const resp = await fetch(url, { method: 'POST', body: formData });
  if (!resp.ok) throw new Error(await resp.text());
  return resp.json();
};

const byJSON = async (url, data) => {
  const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!resp.ok) throw new Error(await resp.text());
  return resp.json();
};

$('summarizeBtn').addEventListener('click', async () => {
  const file = $('file').files[0];
  const prompt = $('prompt').value;
  const text = $('text').value;
  $('status').textContent = 'Summarizing...';

  try {
    let result;
    if (file) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('prompt', prompt);
      if (text) fd.append('text', text);
      result = await byFormData('/api/summarize', fd);
    } else {
      result = await byJSON('/api/summarize', { prompt, text });
    }
    $('summary').value = result.summary || '';
    $('summaryCard').classList.remove('hidden');
    $('status').textContent = 'Done.';
  } catch (e) {
    console.error(e);
    $('status').textContent = 'Error: ' + (e.message || e);
  }
});

$('shareBtn').addEventListener('click', async () => {
  const recipients = $('recipients').value;
  const subject = $('subject').value;
  const summary = $('summary').value;
  $('shareStatus').textContent = 'Sending...';

  try {
    const result = await byJSON('/api/share', { recipients, subject, summary });
    $('shareStatus').textContent = 'Sent! Message ID: ' + (result.messageId || 'OK');
  } catch (e) {
    console.error(e);
    $('shareStatus').textContent = 'Error: ' + (e.message || e);
  }
});
