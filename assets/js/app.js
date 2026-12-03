
    const APP_SCRIPT_URL = document.currentScript?.src || new URL('assets/js/app.js', document.baseURI).href;
    const TOOLS = [
      {id:'image-resize',icon:'↗',title:'Image resize & crop',desc:'Change image dimensions and crop a selected area.',cat:'Images',tag:'Everyday'},
      {id:'image-compress',icon:'◒',title:'Image compressor',desc:'Reduce image file size and compare the result.',cat:'Images',tag:'Everyday'},
      {id:'image-convert',icon:'▧',title:'Image format converter',desc:'Convert images between PNG, JPG and WebP.',cat:'Images',tag:'Everyday'},
      {id:'pdf-merge',icon:'▤',title:'PDF merger',desc:'Combine multiple PDF documents into one file.',cat:'PDF',tag:'Popular'},
      {id:'pdf-split',icon:'⫶',title:'PDF split & extract',desc:'Extract the page numbers you need into a new PDF.',cat:'PDF',tag:'Popular'},
      {id:'pdf-compress',icon:'⇩',title:'PDF compressor',desc:'Create a smaller, image-based copy of a PDF.',cat:'PDF',tag:'Beta'},
      {id:'images-pdf',icon:'▣',title:'Images to PDF',desc:'Combine JPG, PNG and WebP images into a PDF.',cat:'PDF',tag:'Popular'},
      {id:'pdf-images',icon:'▧',title:'PDF to images',desc:'Render PDF pages as PNG images and download a ZIP.',cat:'PDF',tag:'Popular'},
      {id:'json',icon:'{ }',title:'JSON formatter',desc:'Validate, format, minify and download JSON.',cat:'Developer',tag:'Developer'},
      {id:'diff',icon:'⇄',title:'Text & code diff',desc:'Compare two text or code versions line by line.',cat:'Developer',tag:'Developer'},
      {id:'qr',icon:'▦',title:'QR code generator',desc:'Create a static QR code for a URL or plain text.',cat:'Marketing',tag:'Marketing'},
      {id:'utm',icon:'↗',title:'UTM campaign builder',desc:'Build trackable campaign URLs with UTM parameters.',cat:'Marketing',tag:'Marketing'},
      {id:'password',icon:'⌑',title:'Password generator',desc:'Generate strong random passwords on your device.',cat:'Everyday',tag:'Privacy'},
      {id:'uuid-hash',icon:'#',title:'UUID & file hash',desc:'Create UUIDs and calculate a file SHA-256 hash.',cat:'Everyday',tag:'Privacy'},
      {id:'calculator',icon:'∑',title:'Unit, date & time calculator',desc:'Convert common units, find date gaps and calculate durations.',cat:'Everyday',tag:'Everyday'}
    ];
    const TOOL_PAGE_PATHS = {
      'image-resize':'tools/image-resize/',
      'image-compress':'tools/image-compressor/',
      'image-convert':'tools/image-converter/',
      'pdf-merge':'tools/pdf-merger/',
      'pdf-split':'tools/pdf-splitter/',
      'pdf-compress':'tools/pdf-compressor/',
      'images-pdf':'tools/images-to-pdf/',
      'pdf-images':'tools/pdf-to-images/',
      'json':'tools/json-formatter/',
      'diff':'tools/text-diff/',
      'qr':'tools/qr-code-generator/',
      'utm':'tools/utm-builder/',
      'password':'tools/password-generator/',
      'uuid-hash':'tools/uuid-hash/',
      'calculator':'tools/unit-date-time-calculator/'
    };
    let activeFilter='All';
    const $=s=>document.querySelector(s);
    const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    function renderCards(){
      const q=$('#searchInput').value.trim().toLowerCase();
      const found=TOOLS.filter(t=>(activeFilter==='All'||t.cat===activeFilter)&&[t.title,t.desc,t.cat,t.tag].join(' ').toLowerCase().includes(q));
      $('#toolGrid').innerHTML=found.length?found.map(t=>{
        const cardContent=`<span class="card-top"><span class="tool-icon">${t.icon}</span><span class="tag">${t.tag}</span></span><h3>${t.title}</h3><p>${t.desc}</p><span class="card-foot">Open tool <span class="arrow">↗</span></span>`;
        const pagePath=TOOL_PAGE_PATHS[t.id];
        return pagePath
          ? `<a class="tool-card" href="${pagePath}" data-tool="${t.id}">${cardContent}</a>`
          : `<button class="tool-card" type="button" data-tool="${t.id}">${cardContent}</button>`;
      }).join(''):'<div class="empty-state">No matching tools. Try a different search.</div>';
      $('#resultCount').textContent=`${found.length} tool${found.length===1?'':'s'} available`;
      document.querySelectorAll('button[data-tool]').forEach(b=>b.addEventListener('click',()=>openTool(b.dataset.tool)));
    }
    $('#searchInput').addEventListener('input',renderCards);$('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;activeFilter=b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));renderCards();});
    $('#backBtn').addEventListener('click',()=>{
      if(document.body.dataset.toolPage){window.location.href='../../#directory';return;}
      $('#workView').classList.remove('show');
      $('#directory').classList.remove('hide');
      window.scrollTo({top:0,behavior:'smooth'});
    });
    function openTool(id){const t=TOOLS.find(x=>x.id===id);if(!t)return;$('#directory').classList.add('hide');$('#workView').classList.add('show');$('#workTitle').textContent=t.title;$('#workDesc').textContent=t.desc;$('#toolWorkspace').innerHTML=renderTool(id);window.scrollTo({top:0,behavior:'smooth'});bindTool(id);}
    function note(text='Your files stay on this device during processing.'){return `<div class="privacy-note"><span>🔒</span><span><b>Privacy by design.</b> ${text} This page uses public CDN libraries for application code; it does not upload your selected files to a processing server.</span></div>`;}
    function status(msg,type=''){const el=$('#toolStatus');if(!el)return;el.className='status show '+type;el.textContent=msg;}
    function loading(msg){const el=$('#toolStatus');if(el){el.className='status show';el.innerHTML='<span class="loader"></span>'+esc(msg);}}
    function fileField(id,label,accept,multiple=false,help=''){return `<div class="field"><label for="${id}">${label}</label><input class="control" id="${id}" type="file" accept="${accept}" ${multiple?'multiple':''}/>${help?`<small>${help}</small>`:''}</div>`;}
    function field(id,label,value,type='text',help=''){return `<div class="field"><label for="${id}">${label}</label><input class="control" id="${id}" type="${type}" value="${value}"/>${help?`<small>${help}</small>`:''}</div>`;}
    function selectField(id,label,options){return `<div class="field"><label for="${id}">${label}</label><select class="control" id="${id}">${options.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join('')}</select></div>`;}
    function renderTool(id){
      const head=id==='json'
        ? '<div class="privacy-note"><span>🔒</span><span><b>Privacy by design.</b> JSON is parsed and transformed inside this browser page. No JSON content is uploaded to a processing server.</span></div>'
        : note();
      if(id==='image-resize')return `${head}<div class="split-layout"><div>${fileField('imgFile','Choose an image','image/*')}<p class="preview-label">SOURCE PREVIEW</p><div class="preview-box" id="imgPreview"><div class="preview-placeholder">Your image preview will appear here.</div></div></div><div><div class="field-grid">${field('outW','Output width (px)','1200','number')}${field('outH','Output height (px)','800','number')}</div><div class="field-grid">${field('cropX','Crop left (%)','0','number')}${field('cropY','Crop top (%)','0','number')}${field('cropW','Crop width (%)','100','number')}${field('cropH','Crop height (%)','100','number')}</div>${selectField('imgOutFormat','Output format',[['image/png','PNG'],['image/jpeg','JPG'],['image/webp','WebP']])}</div></div><div class="actions"><button class="btn" id="processImage">Crop & resize image</button></div><div id="toolStatus" class="status"></div><div id="imageOutput"></div><p class="tool-footnote">Crop values are percentages of the original image. For JPG, transparent areas are filled with white.</p>`;
      if(id==='image-compress')return `${head}<div class="split-layout"><div>${fileField('imgFile','Choose an image','image/*')}<p class="preview-label">SOURCE PREVIEW</p><div class="preview-box" id="imgPreview"><div class="preview-placeholder">Your image preview will appear here.</div></div></div><div>${field('maxWidth','Maximum width (px; 0 = keep original)','1920','number')}<div class="field"><label for="quality">Quality: <span id="qualityVal">0.78</span></label><input id="quality" class="control" type="range" min="0.2" max="1" step="0.01" value="0.78"/></div>${selectField('imgOutFormat','Output format',[['image/webp','WebP (recommended)'],['image/jpeg','JPG'],['image/png','PNG (lossless)']])}</div></div><div class="actions"><button class="btn" id="processImage">Compress image</button></div><div id="toolStatus" class="status"></div><div id="imageOutput"></div><p class="tool-footnote">PNG is lossless, so the quality slider does not reduce its image quality. Actual file-size reduction depends on the source image.</p>`;
      if(id==='image-convert')return `${head}<div class="split-layout"><div>${fileField('imgFile','Choose an image','image/*')}<p class="preview-label">SOURCE PREVIEW</p><div class="preview-box" id="imgPreview"><div class="preview-placeholder">Your image preview will appear here.</div></div></div><div>${selectField('imgOutFormat','Convert to',[['image/png','PNG'],['image/jpeg','JPG'],['image/webp','WebP']])}<div class="field"><label for="convertQuality">Quality for JPG / WebP: <span id="qualityVal">0.9</span></label><input id="convertQuality" class="control" type="range" min="0.2" max="1" step="0.01" value="0.9"/></div></div></div><div class="actions"><button class="btn" id="processImage">Convert image</button></div><div id="toolStatus" class="status"></div><div id="imageOutput"></div><p class="tool-footnote">Converting transparent PNG/WebP to JPG replaces transparency with a white background.</p>`;
      if(id==='pdf-merge')return `${head}<div class="field"><label for="pdfFiles">Add PDF files</label><input class="control" id="pdfFiles" type="file" accept="application/pdf,.pdf" multiple/><small>Select one PDF at a time or several together. Each new selection is added to the existing list.</small></div><div class="pdf-queue-heading"><strong>Files to merge</strong><span id="pdfQueueCount">0 files</span></div><div id="fileList" class="pdf-queue"><p class="help">No PDFs added yet. Choose files above to build your merge list.</p></div><p class="tool-footnote">Files are merged in the order shown. Use Move up / Move down to change the order, or Remove to exclude a file.</p><div class="actions"><button class="btn" id="mergePdf">Merge PDFs</button></div><div id="toolStatus" class="status"></div>`;
      if(id==='pdf-split')return `${head}${fileField('pdfFile','Choose a PDF','application/pdf,.pdf')} ${field('pageRanges','Pages to extract','1, 3-5','text','Use page numbers separated by commas and ranges, e.g. 1,3-5,8. Page numbering starts at 1.')}<div class="actions"><button class="btn" id="extractPdf">Extract selected pages</button></div><div id="toolStatus" class="status"></div>`;
      if(id==='pdf-compress')return `${head}<div class="privacy-note" style="background:#fff7e8;color:#805516;border-color:#f3e1b7"><span>⚠</span><span><b>Important:</b> This creates a rasterized copy. Searchable text, forms, links and vector quality will be lost. Keep your original PDF. Output may not be smaller for every document.</span></div>${fileField('pdfFile','Choose a PDF','application/pdf,.pdf')}<div class="field"><label for="pdfScale">Render resolution: <span id="pdfScaleVal">1.2×</span></label><input class="control" id="pdfScale" type="range" min="0.6" max="2" step="0.1" value="1.2"/><small>Lower resolution usually creates a smaller file but reduces readability.</small></div><div class="field"><label for="pdfQuality">JPEG quality: <span id="pdfQualityVal">0.65</span></label><input class="control" id="pdfQuality" type="range" min="0.25" max="0.95" step="0.05" value="0.65"/></div><div class="actions"><button class="btn" id="compressPdf">Create compact PDF</button></div><div id="toolStatus" class="status"></div><div id="pdfOutput"></div>`;
      if(id==='images-pdf')return `${head}${fileField('imageFiles','Choose images (multiple allowed)','image/*',true,'Images are added in the order selected.')} ${selectField('pageSize','PDF page size',[['a4','A4'],['letter','US Letter'],['image','Fit page to each image']])}<div id="fileList" class="help"></div><div class="actions"><button class="btn" id="imagesToPdf">Create PDF</button></div><div id="toolStatus" class="status"></div>`;
      if(id==='pdf-images')return `${head}${fileField('pdfFile','Choose a PDF','application/pdf,.pdf')}<div class="field"><label for="renderScale">Image resolution: <span id="renderScaleVal">1.5×</span></label><input class="control" id="renderScale" type="range" min="0.75" max="3" step="0.25" value="1.5"/><small>Higher resolution creates larger PNG files and uses more memory.</small></div><div class="actions"><button class="btn" id="renderPdf">Convert pages to PNG</button></div><div id="toolStatus" class="status"></div><div id="pdfOutput"></div>`;
      if(id==='json')return `${head}<div class="split-layout"><div class="field"><label for="jsonInput">Input JSON</label><textarea class="control textarea" id="jsonInput" placeholder='{"name":"Prahalad","tools":15}'></textarea></div><div class="field"><label for="jsonOutputText">Output</label><textarea class="control textarea" id="jsonOutputText" readonly placeholder="Formatted or minified JSON appears here."></textarea></div></div>${selectField('indent','Indentation', [['2','2 spaces'],['4','4 spaces'],['tab','Tabs']])}<div class="actions"><button class="btn" id="jsonPretty">Format / validate</button><button class="btn secondary" id="jsonMinify">Minify</button><button class="btn secondary" id="jsonCopy">Copy output</button><button class="btn secondary" id="jsonDownload">Download .json</button></div><div id="toolStatus" class="status"></div>`;
      if(id==='diff')return `${head}<div class="split-layout"><div class="field"><label for="diffA">Original text / code</label><textarea class="control textarea" id="diffA" placeholder="Paste the original version…"></textarea></div><div class="field"><label for="diffB">New text / code</label><textarea class="control textarea" id="diffB" placeholder="Paste the updated version…"></textarea></div></div><div class="actions"><button class="btn" id="compareDiff">Compare versions</button><button class="btn secondary" id="clearDiff">Clear</button></div><div id="toolStatus" class="status"></div><div class="output-box" id="diffOutput" style="display:none"><div class="output-title">Comparison · <span id="diffSummary"></span></div><div id="diffLines"></div></div><p class="tool-footnote">Line-based comparison. For very large files, keep each input under roughly 1,000 lines for a responsive result.</p>`;
      if(id==='qr')return `${head}<div class="split-layout"><div>${'<div class="field"><label for="qrText">Text or URL</label><textarea class="control textarea" id="qrText" placeholder="https://example.com or any text"></textarea></div>'}${field('qrSize','QR image size (px)','320','number')}${selectField('qrLevel','Error correction',[['L','Low (L)'],['M','Medium (M)'],['Q','Quartile (Q)'],['H','High (H)']])}<div class="actions"><button class="btn" id="makeQr">Generate QR code</button></div></div><div><p class="preview-label">QR PREVIEW</p><div class="preview-box"><div id="qrResult" class="preview-placeholder">Your QR code will appear here.</div></div><div class="actions"><button class="btn secondary" id="downloadQr" disabled>Download PNG</button></div></div></div><div id="toolStatus" class="status"></div><p class="tool-footnote">Static QR codes do not include built-in scan analytics or editable destination links.</p>`;
      if(id==='utm')return `${head}<div class="field"><label for="utmUrl">Destination URL</label><input class="control" id="utmUrl" type="url" placeholder="https://example.com/product"/></div><div class="field-grid">${field('utmSource','Campaign source','instagram','text','e.g. google, newsletter, instagram')}${field('utmMedium','Campaign medium','social','text','e.g. cpc, email, social')}${field('utmCampaign','Campaign name','diwali-launch')}${field('utmTerm','Campaign term (optional)','')}${field('utmContent','Campaign content (optional)','')}${field('utmId','Campaign ID (optional)','')}</div><div class="actions"><button class="btn" id="buildUtm">Build campaign URL</button><button class="btn secondary" id="copyUtm">Copy URL</button></div><div class="field"><label for="utmOutput">Generated URL</label><textarea class="control textarea" id="utmOutput" readonly placeholder="Your tagged URL appears here."></textarea></div><div id="toolStatus" class="status"></div><p class="tool-footnote">UTM parameters are visible in analytics URLs. Do not put personal data, email addresses or secrets in campaign values.</p>`;
      if(id==='password')return `${head}<div class="field-grid">${field('passLength','Password length','20','number')}<div class="field"><label>Character sets</label><div style="display:grid;gap:8px;font-size:12px"><label><input type="checkbox" id="passLower" checked/> Lowercase (a-z)</label><label><input type="checkbox" id="passUpper" checked/> Uppercase (A-Z)</label><label><input type="checkbox" id="passNumbers" checked/> Numbers (0-9)</label><label><input type="checkbox" id="passSymbols" checked/> Symbols (!@#…)</label></div></div></div><div class="field"><label for="passOutput">Generated password</label><input id="passOutput" class="control" type="text" readonly placeholder="Generate a password"/></div><div class="actions"><button class="btn" id="makePassword">Generate secure password</button><button class="btn secondary" id="copyPassword">Copy password</button></div><div id="toolStatus" class="status"></div><p class="tool-footnote">Uses the browser's cryptographic random number generator. Do not reuse passwords; store them in a trusted password manager.</p>`;
      if(id==='uuid-hash')return `${head}<div class="output-box"><div class="output-title">Generate UUID v4</div><div class="field"><label for="uuidOutput">New UUID</label><input class="control" id="uuidOutput" readonly/></div><div class="actions"><button class="btn" id="makeUuid">Generate UUID</button><button class="btn secondary" id="copyUuid">Copy UUID</button></div></div><div class="output-box"><div class="output-title">Calculate file SHA-256 hash</div>${fileField('hashFile','Choose a file','*/*')}<div class="actions"><button class="btn" id="makeHash">Calculate SHA-256</button><button class="btn secondary" id="copyHash">Copy hash</button></div><div class="field"><label for="hashOutput">SHA-256 result</label><textarea class="control textarea" id="hashOutput" readonly placeholder="Hash will appear here."></textarea></div></div><div id="toolStatus" class="status"></div><p class="tool-footnote">SHA-256 reads the full file into memory in this implementation. For very large files, use a dedicated streaming hash tool.</p>`;
      if(id==='calculator')return `${head}<div class="output-box"><div class="output-title">Unit converter</div>${selectField('unitType','Measurement',[['length','Length'],['weight','Weight / mass'],['temperature','Temperature'],['storage','Digital storage'],['time','Time']])}<div class="field-grid"><div class="field"><label for="unitValue">Value</label><input class="control" id="unitValue" type="number" value="1"/></div><div class="field"><label for="unitResult">Converted value</label><input class="control" id="unitResult" readonly/></div><div class="field"><label for="unitFrom">From</label><select class="control" id="unitFrom"></select></div><div class="field"><label for="unitTo">To</label><select class="control" id="unitTo"></select></div></div><div id="unitExplain" class="help"></div></div><div class="output-box"><div class="output-title">Date difference</div><div class="field-grid">${field('dateA','Start date','','date')}${field('dateB','End date','','date')}</div><div id="dateResult" class="metric-row"></div></div><div class="output-box"><div class="output-title">Time duration</div><div class="field-grid">${field('timeA','Start time','09:00','time')}${field('timeB','End time','17:30','time')}</div><label style="font-size:12px"><input type="checkbox" id="overnight"/> End time is on the next day</label><div id="timeResult" class="metric-row"></div></div><div id="toolStatus" class="status"></div>`;
      return '<p>Tool not found.</p>';
    }
    function bindTool(id){
      if(['image-resize','image-compress','image-convert'].includes(id))return bindImage(id);
      if(id==='pdf-merge')return bindPdfMerge();if(id==='pdf-split')return bindPdfSplit();if(id==='pdf-compress')return bindPdfCompress();if(id==='images-pdf')return bindImagesPdf();if(id==='pdf-images')return bindPdfImages();if(id==='json')return bindJson();if(id==='diff')return bindDiff();if(id==='qr')return bindQr();if(id==='utm')return bindUtm();if(id==='password')return bindPassword();if(id==='uuid-hash')return bindUuidHash();if(id==='calculator')return bindCalculator();
    }
    function bytes(n){if(!Number.isFinite(n))return '—';const u=['B','KB','MB','GB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return `${n.toFixed(i?2:0)} ${u[i]}`;}
    function downloadBlob(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
    function downloadBytes(data,name,type='application/octet-stream'){downloadBlob(new Blob([data],{type}),name);}
    function safeName(n){return (n||'file').replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'-').slice(0,60)||'file';}
    function loadImage(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('This image could not be opened by the browser.'))};img.src=url;});}
    function canvasBlob(canvas,type,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('The browser could not create the output image.')),type,quality));}
    function bindImage(id){let file=null,img=null;$('#imgFile').addEventListener('change',async e=>{file=e.target.files[0];if(!file)return;if(file.size>80*1024*1024){status('This file is larger than the 80 MB soft limit. Try a smaller image.','error');return;}try{img=await loadImage(file);$('#imgPreview').innerHTML=`<img src="${URL.createObjectURL(file)}" alt="Selected image preview"/>`;if($('#outW'))$('#outW').value=img.naturalWidth;if($('#outH'))$('#outH').value=img.naturalHeight;status(`Loaded ${file.name} · ${img.naturalWidth} × ${img.naturalHeight} · ${bytes(file.size)}`,'success');}catch(err){status(err.message,'error');}});
      if($('#quality'))$('#quality').addEventListener('input',e=>$('#qualityVal').textContent=e.target.value);if($('#convertQuality'))$('#convertQuality').addEventListener('input',e=>$('#qualityVal').textContent=e.target.value);
      $('#processImage').addEventListener('click',async()=>{if(!file||!img){status('Choose an image first.','error');return;}try{loading('Processing image locally…');let sx=0,sy=0,sw=img.naturalWidth,sh=img.naturalHeight;if(id==='image-resize'){const x=+$('#cropX').value,y=+$('#cropY').value,w=+$('#cropW').value,h=+$('#cropH').value;if([x,y,w,h].some(v=>!Number.isFinite(v))||x<0||y<0||w<=0||h<=0||x+w>100||y+h>100)throw new Error('Crop percentages must be valid and stay within 0–100%.');sx=img.naturalWidth*x/100;sy=img.naturalHeight*y/100;sw=img.naturalWidth*w/100;sh=img.naturalHeight*h/100;}let ow,oh;if(id==='image-resize'){ow=+$('#outW').value;oh=+$('#outH').value;}else if(id==='image-compress'){const max=+$('#maxWidth').value||0;const ratio=max>0?Math.min(1,max/img.naturalWidth):1;ow=Math.round(img.naturalWidth*ratio);oh=Math.round(img.naturalHeight*ratio);}else{ow=img.naturalWidth;oh=img.naturalHeight;}if(!Number.isInteger(ow)||!Number.isInteger(oh)||ow<1||oh<1||ow>12000||oh>12000)throw new Error('Output dimensions must be between 1 and 12,000 pixels.');const canvas=document.createElement('canvas');canvas.width=ow;canvas.height=oh;const ctx=canvas.getContext('2d');const fmt=$('#imgOutFormat').value;if(fmt==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,ow,oh);}ctx.drawImage(img,sx,sy,sw,sh,0,0,ow,oh);const q=id==='image-compress'?+$('#quality').value:id==='image-convert'?+$('#convertQuality').value:.92;const blob=await canvasBlob(canvas,fmt,q);const ext=fmt==='image/jpeg'?'jpg':fmt==='image/webp'?'webp':'png';const old=file.size,ratio=old?Math.round((1-blob.size/old)*100):0;$('#imageOutput').innerHTML=`<div class="output-box"><div class="output-title">Ready to download</div><div class="metric-row"><span class="metric"><b>${ow} × ${oh}</b>Output dimensions</span><span class="metric"><b>${bytes(old)}</b>Original size</span><span class="metric"><b>${bytes(blob.size)}</b>Output size</span><span class="metric"><b>${ratio>=0?ratio+'% smaller':Math.abs(ratio)+'% larger'}</b>Size change</span></div><button class="btn green" id="downloadImage">Download ${ext.toUpperCase()}</button></div>`;$('#downloadImage').addEventListener('click',()=>downloadBlob(blob,`${safeName(file.name)}-prahalad.${ext}`));status('Done. Your file was processed in this browser.','success');}catch(err){status(err.message||'Image processing failed.','error');}});
    }
    function needLib(name){if(name==='pdf'&&!window.PDFLib)throw new Error('PDF library did not load. Check your internet connection and refresh the page.');if(name==='zip'&&!window.JSZip)throw new Error('ZIP library did not load. Check your internet connection and refresh the page.');if(name==='qr'&&!window.QRCode)throw new Error('QR library did not load. Check your internet connection and refresh the page.');if(name==='pdfjs'&&!window.pdfjsLib)throw new Error('PDF renderer did not load. Check your internet connection and refresh the page.');}
    async function pdfBytes(file){return new Uint8Array(await file.arrayBuffer());}
    function bindPdfMerge(){
      const inp=$('#pdfFiles');
      const list=$('#fileList');
      const selectedFiles=[];

      function renderQueue(){
        list.innerHTML='';
        $('#pdfQueueCount').textContent=`${selectedFiles.length} file${selectedFiles.length===1?'':'s'}`;
        if(!selectedFiles.length){
          const empty=document.createElement('p');
          empty.className='help';
          empty.textContent='No PDFs added yet. Choose files above to build your merge list.';
          list.appendChild(empty);
          return;
        }
        selectedFiles.forEach((file,index)=>{
          const row=document.createElement('div');
          row.className='pdf-queue-item';
          const info=document.createElement('div');
          info.className='pdf-queue-info';
          const name=document.createElement('strong');
          name.textContent=`${index+1}. ${file.name}`;
          const size=document.createElement('small');
          size.textContent=bytes(file.size);
          info.append(name,size);

          const actions=document.createElement('div');
          actions.className='pdf-queue-actions';
          const up=document.createElement('button');
          up.type='button';
          up.className='btn secondary pdf-queue-btn';
          up.textContent='Move up';
          up.disabled=index===0;
          up.setAttribute('aria-label',`Move ${file.name} up`);
          up.addEventListener('click',()=>{
            [selectedFiles[index-1],selectedFiles[index]]=[selectedFiles[index],selectedFiles[index-1]];
            renderQueue();
          });
          const down=document.createElement('button');
          down.type='button';
          down.className='btn secondary pdf-queue-btn';
          down.textContent='Move down';
          down.disabled=index===selectedFiles.length-1;
          down.setAttribute('aria-label',`Move ${file.name} down`);
          down.addEventListener('click',()=>{
            [selectedFiles[index],selectedFiles[index+1]]=[selectedFiles[index+1],selectedFiles[index]];
            renderQueue();
          });
          const remove=document.createElement('button');
          remove.type='button';
          remove.className='btn secondary pdf-queue-btn';
          remove.textContent='Remove';
          remove.setAttribute('aria-label',`Remove ${file.name}`);
          remove.addEventListener('click',()=>{
            selectedFiles.splice(index,1);
            renderQueue();
            status(`Removed ${file.name} from the merge list.`,'success');
          });
          actions.append(up,down,remove);
          row.append(info,actions);
          list.appendChild(row);
        });
      }

      inp.addEventListener('change',()=>{
        const chosen=[...inp.files];
        let added=0;
        let rejected=0;
        for(const file of chosen){
          if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name)){
            rejected++;
            continue;
          }
          const key=`${file.name.toLowerCase()}|${file.size}|${file.lastModified}`;
          const alreadyAdded=selectedFiles.some(existing=>`${existing.name.toLowerCase()}|${existing.size}|${existing.lastModified}`===key);
          if(alreadyAdded)continue;
          selectedFiles.push(file);
          added++;
        }
        inp.value='';
        renderQueue();
        if(rejected){
          status('Only PDF files can be added. Non-PDF files were skipped.','error');
        }else if(added){
          status(`Added ${added} PDF file${added===1?'':'s'}. ${selectedFiles.length} total in the merge list.`,'success');
        }else if(chosen.length){
          status('Those PDFs are already in the merge list.','error');
        }
      });

      $('#mergePdf').addEventListener('click',async()=>{
        try{
          needLib('pdf');
          const files=[...selectedFiles];
          if(files.length<2)throw new Error('Add at least two PDF files to the list.');
          loading('Merging PDF documents…');
          const merged=await PDFLib.PDFDocument.create();
          for(const file of files){
            if(file.size>150*1024*1024)throw new Error(`${file.name} is above the 150 MB soft limit.`);
            const src=await PDFLib.PDFDocument.load(await pdfBytes(file));
            const pages=await merged.copyPages(src,src.getPageIndices());
            pages.forEach(page=>merged.addPage(page));
          }
          const out=await merged.save();
          downloadBytes(out,'merged-pdf.pdf','application/pdf');
          status(`Merged ${files.length} files into one PDF (${merged.getPageCount()} pages).`,'success');
        }catch(error){
          status(error.message||'Could not merge these PDFs.','error');
        }
      });
    }
    function parseRanges(s,max){const indexes=new Set();for(const part of s.split(',').map(x=>x.trim()).filter(Boolean)){const m=part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw new Error(`Invalid page range: ${part}`);let a=+m[1],b=m[2]?+m[2]:a;if(a<1||b<a||b>max)throw new Error(`Page range ${part} is outside 1–${max}.`);for(let i=a;i<=b;i++)indexes.add(i-1);}if(!indexes.size)throw new Error('Enter at least one page number.');return [...indexes].sort((a,b)=>a-b);}
    function bindPdfSplit(){ $('#extractPdf').addEventListener('click',async()=>{try{needLib('pdf');const f=$('#pdfFile').files[0];if(!f)throw new Error('Choose a PDF first.');loading('Reading PDF pages…');const src=await PDFLib.PDFDocument.load(await pdfBytes(f));const ix=parseRanges($('#pageRanges').value,src.getPageCount());const out=await PDFLib.PDFDocument.create();const pages=await out.copyPages(src,ix);pages.forEach(p=>out.addPage(p));downloadBytes(await out.save(),`${safeName(f.name)}-pages.pdf`,'application/pdf');status(`Extracted ${ix.length} page(s) from a ${src.getPageCount()}-page PDF.`,'success');}catch(e){status(e.message||'Could not extract pages.','error');}});}
    let pdfJsPromise=null;
    async function getPdfJs(){
      if(window.pdfjsLib)return window.pdfjsLib;
      if(!pdfJsPromise){
        pdfJsPromise=new Promise((resolve,reject)=>{
          const existing=document.querySelector('script[data-pdfjs-loader]');
          if(existing){
            existing.addEventListener('load',()=>window.pdfjsLib?resolve(window.pdfjsLib):reject(new Error('PDF renderer did not initialize.')),{once:true});
            existing.addEventListener('error',()=>reject(new Error('PDF renderer did not load. Check your internet connection.')),{once:true});
            return;
          }
          const script=document.createElement('script');
          script.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
          script.dataset.pdfjsLoader='true';
          script.addEventListener('load',()=>{
            if(!window.pdfjsLib){reject(new Error('PDF renderer did not initialize.'));return;}
            window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            resolve(window.pdfjsLib);
          },{once:true});
          script.addEventListener('error',()=>reject(new Error('PDF renderer did not load. Check your internet connection.')),{once:true});
          document.head.appendChild(script);
        }).catch(error=>{pdfJsPromise=null;throw error;});
      }
      return pdfJsPromise;
    }
    function bindPdfCompress(){const scale=$('#pdfScale'),quality=$('#pdfQuality');scale.addEventListener('input',()=>$('#pdfScaleVal').textContent=scale.value+'×');quality.addEventListener('input',()=>$('#pdfQualityVal').textContent=quality.value);$('#compressPdf').addEventListener('click',async()=>{try{needLib('pdf');await getPdfJs();const f=$('#pdfFile').files[0];if(!f)throw new Error('Choose a PDF first.');if(f.size>80*1024*1024)throw new Error('For this browser-based beta, choose a PDF under 80 MB.');loading('Rendering and recompressing pages…');const data=await pdfBytes(f);const doc=await pdfjsLib.getDocument({data}).promise;if(doc.numPages>80)throw new Error('This beta supports up to 80 pages per compression job.');const out=await PDFLib.PDFDocument.create();const sc=+scale.value,q=+quality.value;for(let n=1;n<=doc.numPages;n++){const page=await doc.getPage(n);const vp=page.getViewport({scale:sc});const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);const ctx=canvas.getContext('2d',{alpha:false});await page.render({canvasContext:ctx,viewport:vp}).promise;const blob=await canvasBlob(canvas,'image/jpeg',q);const jpg=await out.embedJpg(await blob.arrayBuffer());const base=page.getViewport({scale:1});const p=out.addPage([base.width,base.height]);p.drawImage(jpg,{x:0,y:0,width:base.width,height:base.height});canvas.width=canvas.height=1;}const bytesOut=await out.save();const outBlob=new Blob([bytesOut],{type:'application/pdf'});const diff=f.size?Math.round((1-outBlob.size/f.size)*100):0;$('#pdfOutput').innerHTML=`<div class="output-box"><div class="output-title">Compact PDF created</div><div class="metric-row"><span class="metric"><b>${bytes(f.size)}</b>Original</span><span class="metric"><b>${bytes(outBlob.size)}</b>Output</span><span class="metric"><b>${diff>=0?diff+'% smaller':Math.abs(diff)+'% larger'}</b>Size change</span></div><button class="btn green" id="downloadPdf">Download compact PDF</button><p class="tool-footnote">This PDF contains page images, not the original text/vector elements.</p></div>`;$('#downloadPdf').addEventListener('click',()=>downloadBlob(outBlob,`${safeName(f.name)}-compact.pdf`));status('Finished. Compare the output size and readability before replacing your original.','success');}catch(e){status(e.message||'PDF compression failed.','error');}});}
    function bindImagesPdf(){const inp=$('#imageFiles');inp.addEventListener('change',()=>$('#fileList').textContent=[...inp.files].map((f,i)=>`${i+1}. ${f.name}`).join('   ·   '));$('#imagesToPdf').addEventListener('click',async()=>{try{needLib('pdf');const files=[...inp.files];if(!files.length)throw new Error('Choose at least one image.');loading('Creating PDF from images…');const pdf=await PDFLib.PDFDocument.create();const size=$('#pageSize').value;for(const f of files){const img=await loadImage(f);const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0);const jpg=await canvasBlob(c,'image/jpeg',.94);const emb=await pdf.embedJpg(await jpg.arrayBuffer());let pw,ph;if(size==='a4'){pw=595.28;ph=841.89}else if(size==='letter'){pw=612;ph=792}else{pw=img.naturalWidth*.75;ph=img.naturalHeight*.75;}const page=pdf.addPage([pw,ph]);const ratio=Math.min((pw-36)/emb.width,(ph-36)/emb.height);const w=emb.width*ratio,h=emb.height*ratio;page.drawImage(emb,{x:(pw-w)/2,y:(ph-h)/2,width:w,height:h});}downloadBytes(await pdf.save(),'images-to-pdf.pdf','application/pdf');status(`Created a ${files.length}-page PDF.`,'success');}catch(e){status(e.message||'Could not create PDF.','error');}});}
    function bindPdfImages(){const r=$('#renderScale');r.addEventListener('input',()=>$('#renderScaleVal').textContent=r.value+'×');$('#renderPdf').addEventListener('click',async()=>{try{await getPdfJs();needLib('zip');const f=$('#pdfFile').files[0];if(!f)throw new Error('Choose a PDF first.');if(f.size>100*1024*1024)throw new Error('Choose a PDF under 100 MB for this browser-based beta.');loading('Rendering PDF pages…');const doc=await pdfjsLib.getDocument({data:await pdfBytes(f)}).promise;if(doc.numPages>100)throw new Error('This beta supports up to 100 pages per job.');const zip=new JSZip(),scale=+r.value;for(let n=1;n<=doc.numPages;n++){const page=await doc.getPage(n),vp=page.getViewport({scale});const c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;const blob=await canvasBlob(c,'image/png');zip.file(`page-${String(n).padStart(3,'0')}.png`,blob);c.width=c.height=1;}const z=await zip.generateAsync({type:'blob'});downloadBlob(z,`${safeName(f.name)}-pages.zip`);status(`Rendered ${doc.numPages} pages into PNG files and packaged them in a ZIP.`,'success');}catch(e){status(e.message||'Could not render PDF.','error');}});}
    function bindJson(){$('#jsonPretty').addEventListener('click',()=>{try{const v=JSON.parse($('#jsonInput').value);const indent=$('#indent').value==='tab'?'\t':Number($('#indent').value);$('#jsonOutputText').value=JSON.stringify(v,null,indent);status('Valid JSON. Formatting complete.','success');}catch(e){status(`Invalid JSON: ${e.message}`,'error');}});$('#jsonMinify').addEventListener('click',()=>{try{$('#jsonOutputText').value=JSON.stringify(JSON.parse($('#jsonInput').value));status('Valid JSON. Minified output is ready.','success');}catch(e){status(`Invalid JSON: ${e.message}`,'error');}});$('#jsonCopy').addEventListener('click',async()=>{if(!$('#jsonOutputText').value)return status('Create output first.','error');await navigator.clipboard.writeText($('#jsonOutputText').value);status('Output copied to clipboard.','success');});$('#jsonDownload').addEventListener('click',()=>{if(!$('#jsonOutputText').value)return status('Create output first.','error');downloadBlob(new Blob([$('#jsonOutputText').value],{type:'application/json'}),'formatted.json');status('JSON file downloaded.','success');});}
    function bindDiff(){$('#compareDiff').addEventListener('click',()=>{const a=$('#diffA').value.split('\n'),b=$('#diffB').value.split('\n');if(a.length*b.length>1200000)return status('Inputs are too large for this browser diff. Compare fewer lines at a time.','error');const dp=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0,html='',added=0,removed=0;while(i<a.length||j<b.length){if(i<a.length&&j<b.length&&a[i]===b[j]){html+=`<div class="diff-line diff-same">  ${esc(a[i])||' '}</div>`;i++;j++;}else if(j<b.length&&(i===a.length||dp[i][j+1]>=dp[i+1][j])){html+=`<div class="diff-line diff-add">+ ${esc(b[j])||' '}</div>`;added++;j++;}else{html+=`<div class="diff-line diff-del">− ${esc(a[i])||' '}</div>`;removed++;i++;}}$('#diffLines').innerHTML=html;$('#diffSummary').textContent=`${added} additions · ${removed} deletions` ;$('#diffOutput').style.display='block';status('Comparison complete.','success');});$('#clearDiff').addEventListener('click',()=>{$('#diffA').value='';$('#diffB').value='';$('#diffOutput').style.display='none';status('Comparison cleared.');});}
    function bindQr(){let qr=null;$('#makeQr').addEventListener('click',()=>{try{needLib('qr');const text=$('#qrText').value.trim(),size=Math.min(1000,Math.max(100,+$('#qrSize').value||320));if(!text)throw new Error('Enter text or a URL first.');$('#qrResult').innerHTML='';qr=new QRCode($('#qrResult'),{text,width:size,height:size,correctLevel:QRCode.CorrectLevel[$('#qrLevel').value]});$('#downloadQr').disabled=false;status('QR code generated locally.','success');}catch(e){status(e.message||'Could not generate QR code.','error');}});$('#downloadQr').addEventListener('click',()=>{const c=$('#qrResult canvas');const im=$('#qrResult img');let url=c?c.toDataURL('image/png'):im?im.src:null;if(!url)return status('Generate a QR code first.','error');const a=document.createElement('a');a.href=url;a.download='prahalad-tools-qr.png';a.click();});}
    function bindUtm(){$('#buildUtm').addEventListener('click',()=>{try{const raw=$('#utmUrl').value.trim();if(!raw)throw new Error('Enter a destination URL.');const u=new URL(raw);if(!['http:','https:'].includes(u.protocol))throw new Error('Use an http or https destination URL.');const vals={utm_source:$('#utmSource').value,utm_medium:$('#utmMedium').value,utm_campaign:$('#utmCampaign').value,utm_term:$('#utmTerm').value,utm_content:$('#utmContent').value,utm_id:$('#utmId').value};Object.entries(vals).forEach(([k,v])=>{if(v.trim())u.searchParams.set(k,v.trim());});$('#utmOutput').value=u.toString();status('Campaign URL is ready.','success');}catch(e){status(e.message,'error');}});$('#copyUtm').addEventListener('click',async()=>{if(!$('#utmOutput').value)return status('Build the URL first.','error');await navigator.clipboard.writeText($('#utmOutput').value);status('Campaign URL copied.','success');});}
    function randomInt(max){const lim=Math.floor(256/max)*max;const arr=new Uint8Array(1);let x;do{crypto.getRandomValues(arr);x=arr[0];}while(x>=lim);return x%max;}
    function secureShuffle(a){for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
    function bindPassword(){$('#makePassword').addEventListener('click',()=>{try{const len=+$('#passLength').value;if(!Number.isInteger(len)||len<8||len>128)throw new Error('Choose a length between 8 and 128.');const sets=[];if($('#passLower').checked)sets.push('abcdefghijklmnopqrstuvwxyz');if($('#passUpper').checked)sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');if($('#passNumbers').checked)sets.push('0123456789');if($('#passSymbols').checked)sets.push('!@#$%^&*()-_=+[]{}:,.?');if(!sets.length)throw new Error('Select at least one character set.');if(len<sets.length)throw new Error(`Length must be at least ${sets.length} to include every selected set.`);const all=sets.join('');const chars=sets.map(s=>s[randomInt(s.length)]);while(chars.length<len)chars.push(all[randomInt(all.length)]);$('#passOutput').value=secureShuffle(chars).join('');status('Password generated using Web Crypto.','success');}catch(e){status(e.message,'error');}});$('#copyPassword').addEventListener('click',async()=>{if(!$('#passOutput').value)return status('Generate a password first.','error');await navigator.clipboard.writeText($('#passOutput').value);status('Password copied. Avoid pasting it into untrusted sites.','success');});}
    function makeUuid(){if(crypto.randomUUID)return crypto.randomUUID();const a=new Uint8Array(16);crypto.getRandomValues(a);a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=[...a].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}
    function bindUuidHash(){$('#makeUuid').addEventListener('click',()=>{$('#uuidOutput').value=makeUuid();status('UUID v4 generated.','success');});$('#copyUuid').addEventListener('click',async()=>{if(!$('#uuidOutput').value)return status('Generate a UUID first.','error');await navigator.clipboard.writeText($('#uuidOutput').value);status('UUID copied.','success');});$('#makeHash').addEventListener('click',async()=>{try{const f=$('#hashFile').files[0];if(!f)throw new Error('Choose a file first.');if(f.size>300*1024*1024)throw new Error('Choose a file under 300 MB for this in-memory implementation.');loading('Calculating SHA-256…');const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());$('#hashOutput').value=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');status(`SHA-256 calculated for ${f.name} (${bytes(f.size)}).`,'success');}catch(e){status(e.message||'Hash calculation failed.','error');}});$('#copyHash').addEventListener('click',async()=>{if(!$('#hashOutput').value)return status('Calculate a hash first.','error');await navigator.clipboard.writeText($('#hashOutput').value);status('Hash copied.','success');});}
    const UNIT_DATA={length:{m:1,km:1000,cm:.01,mm:.001,mi:1609.344,ft:.3048,in:.0254,yd:.9144},weight:{kg:1,g:.001,mg:.000001,lb:.45359237,oz:.028349523125,tonne:1000},storage:{B:1,KB:1000,MB:1e6,GB:1e9,TB:1e12,KiB:1024,MiB:1048576,GiB:1073741824},time:{s:1,min:60,h:3600,day:86400,week:604800}};
    function unitLabel(k){return ({m:'Metre (m)',km:'Kilometre (km)',cm:'Centimetre (cm)',mm:'Millimetre (mm)',mi:'Mile (mi)',ft:'Foot (ft)',in:'Inch (in)',yd:'Yard (yd)',kg:'Kilogram (kg)',g:'Gram (g)',mg:'Milligram (mg)',lb:'Pound (lb)',oz:'Ounce (oz)',tonne:'Tonne',B:'Byte (B)',KB:'Kilobyte (KB)',MB:'Megabyte (MB)',GB:'Gigabyte (GB)',TB:'Terabyte (TB)',KiB:'Kibibyte (KiB)',MiB:'Mebibyte (MiB)',GiB:'Gibibyte (GiB)',s:'Second',min:'Minute',h:'Hour',day:'Day',week:'Week',C:'Celsius (°C)',F:'Fahrenheit (°F)',K:'Kelvin (K)'})[k]||k;}
    function bindCalculator(){const type=$('#unitType'),from=$('#unitFrom'),to=$('#unitTo'),value=$('#unitValue');function populate(){let keys=type.value==='temperature'?['C','F','K']:Object.keys(UNIT_DATA[type.value]);from.innerHTML=keys.map(k=>`<option value="${k}">${unitLabel(k)}</option>`).join('');to.innerHTML=keys.map(k=>`<option value="${k}">${unitLabel(k)}</option>`).join('');to.selectedIndex=Math.min(1,keys.length-1);convert();}function convert(){const v=Number(value.value),a=from.value,b=to.value;if(!Number.isFinite(v)){$('#unitResult').value='';return;}let res;if(type.value==='temperature'){let c=a==='C'?v:a==='F'?(v-32)*5/9:v-273.15;res=b==='C'?c:b==='F'?c*9/5+32:c+273.15;}else res=v*UNIT_DATA[type.value][a]/UNIT_DATA[type.value][b];$('#unitResult').value=Number(res.toPrecision(12)).toString();$('#unitExplain').textContent=`${v} ${a} = ${$('#unitResult').value} ${b}`;}type.addEventListener('change',populate);[from,to,value].forEach(x=>x.addEventListener('input',convert));populate();function dates(){const a=$('#dateA').value,b=$('#dateB').value;if(!a||!b){$('#dateResult').innerHTML='';return;}const days=Math.round(Math.abs(new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/86400000);$('#dateResult').innerHTML=`<span class="metric"><b>${days}</b>Days apart</span><span class="metric"><b>${Math.floor(days/7)}</b>Full weeks</span><span class="metric"><b>${Math.floor(days/30.4375)}</b>Approx. months</span>`;}$('#dateA').addEventListener('change',dates);$('#dateB').addEventListener('change',dates);function duration(){const a=$('#timeA').value,b=$('#timeB').value;if(!a||!b){$('#timeResult').innerHTML='';return;}const mins=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};let diff=mins(b)-mins(a);if($('#overnight').checked&&diff<0)diff+=1440;if(diff<0){$('#timeResult').innerHTML='<span class="metric">End time is earlier. Enable next day if needed.</span>';return;}$('#timeResult').innerHTML=`<span class="metric"><b>${Math.floor(diff/60)}h ${diff%60}m</b>Duration</span><span class="metric"><b>${(diff/60).toFixed(2)}</b>Decimal hours</span>`;}['timeA','timeB','overnight'].forEach(id=>$('#'+id).addEventListener('change',duration));duration();}
    renderCards();
    const initialToolId=document.body.dataset.toolPage;
    if(initialToolId)openTool(initialToolId);
  