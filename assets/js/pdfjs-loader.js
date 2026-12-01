try {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs';
  window.pdfjsLib = pdfjs;
} catch (error) {
  console.warn('PDF rendering module did not load; merge/split still work through pdf-lib.', error);
}
