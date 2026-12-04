async function showServerMessage() {
  const output = document.querySelector('#server-message');

  try {
    const response = await fetch('/api/hello');
    if (!response.ok) throw new Error('Hello request failed');

    const { message } = await response.json();
    output.textContent = message;
  } catch {
    output.textContent = 'Could not load the server greeting.';
  }
}

showServerMessage();
