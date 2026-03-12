document.addEventListener('DOMContentLoaded', () => {
    const bgElement = document.getElementById('background');
    const bgUploader = document.getElementById('bg-uploader');
    const canvas = document.getElementById('canvas');
    const addLinkBtn = document.getElementById('add-link-btn');
    const addNoteBtn = document.getElementById('add-note-btn');
    const contextMenu = document.getElementById('context-menu');

    let links = [];
    let notes = []; 

    // --- 1. 初始化数据 ---
    chrome.storage.local.get(['bgImage', 'savedLinks', 'savedNotes'], (result) => {
        if (result.bgImage) bgElement.style.backgroundImage = `url(${result.bgImage})`;
        if (result.savedLinks) links = result.savedLinks;
        if (result.savedNotes) notes = result.savedNotes;
        renderAll();
    });

    bgUploader.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            bgElement.style.backgroundImage = `url(${event.target.result})`;
            chrome.storage.local.set({ bgImage: event.target.result });
        };
        reader.readAsDataURL(file);
    });

    document.querySelectorAll('.sys-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            chrome.tabs.create({ url: btn.getAttribute('data-url') });
        });
    });

    // --- 2. 核心渲染逻辑 ---
    function renderAll() {
        canvas.innerHTML = '';
        links.forEach((link, index) => createLinkElement(link, index));
        notes.forEach((note, index) => createNoteElement(note, index));
    }

    function createLinkElement(link, index) {
        const a = document.createElement('a');
        a.href = link.url;
        a.className = 'link-item glass';
        a.target = '_blank';
        a.style.left = (link.x !== undefined ? link.x : window.innerWidth / 2 - 40) + 'px';
        a.style.top = (link.y !== undefined ? link.y : window.innerHeight / 2 - 40) + 'px';
        
        const iconUrl = link.icon || `https://www.google.com/s2/favicons?domain=${new URL(link.url).hostname}&sz=128`;
        a.innerHTML = `<img src="${iconUrl}"><span class="title">${link.title}</span>`;
        
        makeDraggable(a, link, () => {
            chrome.storage.local.set({ savedLinks: links });
        }, true); 

        a.addEventListener('contextmenu', (e) => {
            e.preventDefault(); e.stopPropagation();
            activeLinkIndex = index;
            contextMenu.style.left = `${e.pageX}px`;
            contextMenu.style.top = `${e.pageY}px`;
            contextMenu.classList.remove('hidden');
        });

        canvas.appendChild(a);
    }

    function createNoteElement(note, index) {
        const div = document.createElement('div');
        div.className = 'note-item glass';
        div.style.left = (note.x !== undefined ? note.x : window.innerWidth / 2 - 100) + 'px';
        div.style.top = (note.y !== undefined ? note.y : window.innerHeight / 2 - 50) + 'px';

        const textarea = document.createElement('textarea');
        textarea.value = note.text || '';
        textarea.placeholder = "输入便签内容...";
        textarea.rows = 1;

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-note';
        delBtn.innerText = '×';
        delBtn.title = '删除便签';

        div.appendChild(delBtn);
        div.appendChild(textarea);

        const autoResize = () => {
            textarea.style.height = 'auto';
            textarea.style.height = textarea.scrollHeight + 'px';
        };
        textarea.addEventListener('input', () => {
            autoResize();
            notes[index].text = textarea.value;
            chrome.storage.local.set({ savedNotes: notes });
        });
        setTimeout(autoResize, 0);

        delBtn.addEventListener('click', () => {
            notes.splice(index, 1);
            chrome.storage.local.set({ savedNotes: notes }, renderAll);
        });

        makeDraggable(div, note, () => {
            chrome.storage.local.set({ savedNotes: notes });
        }, false);

        canvas.appendChild(div);
    }

    // --- 3. 绝对定位自由拖拽算法 (已修复乱跑Bug) ---
    function makeDraggable(element, dataObj, saveCallback, isLink) {
        let isDragging = false, isMoved = false;
        let startX, startY, initialX, initialY;

        // 关键修复：阻止 a 标签和 img 标签的浏览器默认原生拖放行为！
        element.ondragstart = () => false;

        element.addEventListener('mousedown', (e) => {
            if (e.target.tagName.toLowerCase() === 'textarea' || e.target.tagName.toLowerCase() === 'button') return;
            if (e.button !== 0) return; 
            isDragging = true; isMoved = false;
            startX = e.clientX; startY = e.clientY;
            initialX = element.offsetLeft; initialY = element.offsetTop;
            element.style.zIndex = 1000;
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) isMoved = true; 
            element.style.left = `${initialX + dx}px`;
            element.style.top = `${initialY + dy}px`;
        });

        document.addEventListener('mouseup', (e) => {
            if (!isDragging) return;
            isDragging = false;
            element.style.zIndex = '';
            if (isMoved) {
                dataObj.x = element.offsetLeft;
                dataObj.y = element.offsetTop;
                saveCallback();
            }
        });

        if (isLink) {
            element.addEventListener('click', (e) => {
                if (isMoved) e.preventDefault(); 
            });
        }
    }

    // --- 4. 添加功能 ---
    addLinkBtn.addEventListener('click', () => {
        // 直接要求输入网址，不再弹出任何名称确认框
        let url = prompt('请输入网站地址:');
        if (!url) return;
        if (!url.startsWith('http')) url = 'https://' + url;

        // 静默自动提取域名作为默认名称
        let title = '未知网站';
        try {
            // 提取网址中的域名并去掉 www.
            title = new URL(url).hostname.replace('www.', '');
        } catch (e) {
            // 如果解析失败则保持“未知网站”
        }

        links.push({ title, url, x: window.innerWidth/2 - 40, y: window.innerHeight/2 - 40 });
        chrome.storage.local.set({ savedLinks: links }, renderAll);
    });

    addNoteBtn.addEventListener('click', () => {
        notes.push({ text: '', x: window.innerWidth/2 - 100, y: window.innerHeight/2 - 50 });
        chrome.storage.local.set({ savedNotes: notes }, renderAll);
    });

    // --- 5. 右键菜单逻辑 ---
    let activeLinkIndex = null;
    document.addEventListener('click', () => contextMenu.classList.add('hidden'));

    document.getElementById('menu-rename').addEventListener('click', () => {
        const newTitle = prompt('重命名:', links[activeLinkIndex].title);
        if (newTitle) { links[activeLinkIndex].title = newTitle; chrome.storage.local.set({ savedLinks: links }, renderAll); }
    });
    document.getElementById('menu-edit-url').addEventListener('click', () => {
        const newUrl = prompt('编辑网址:', links[activeLinkIndex].url);
        if (newUrl) { links[activeLinkIndex].url = newUrl.startsWith('http')?newUrl:'https://'+newUrl; chrome.storage.local.set({ savedLinks: links }, renderAll); }
    });
    document.getElementById('menu-edit-icon').addEventListener('click', () => {
        const input = prompt('【修改图标】\n1. 粘贴图片网址\n2. 输入一个 Emoji (如 🍎 或 💻)\n3. 留空并直接点击"确定"，即可上传本地图片\n\n请输入：', '');
        
        if (input !== null) { // 如果用户没有点击取消
            if (input.trim() === '') {
                // 3. 触发本地图片上传
                const uploader = document.getElementById('icon-uploader');
                uploader.onchange = (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                            links[activeLinkIndex].icon = event.target.result; // 保存为 Base64
                            chrome.storage.local.set({ savedLinks: links }, renderAll);
                        };
                        reader.readAsDataURL(file);
                    }
                    uploader.value = ''; // 清空选择，方便下次同名文件上传
                };
                uploader.click();
            } else if (!input.startsWith('http') && !input.startsWith('data:')) {
                // 2. 生成 Emoji 色块图标
                // 利用 SVG 动态画一个带毛玻璃底色的圆角矩形，把 Emoji 放中间
                const char = input.substring(0, 2); // 取前两个字符防止溢出
                const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="25" fill="#ffffff" fill-opacity="0.3"/><text x="50%" y="50%" font-size="60" text-anchor="middle" dominant-baseline="central">${char}</text></svg>`;
                links[activeLinkIndex].icon = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
                chrome.storage.local.set({ savedLinks: links }, renderAll);
            } else {
                // 1. 普通网络图片链接
                links[activeLinkIndex].icon = input;
                chrome.storage.local.set({ savedLinks: links }, renderAll);
            }
        }
    });
    document.getElementById('menu-delete').addEventListener('click', () => {
        if(confirm(`确定要删除吗？`)) { links.splice(activeLinkIndex, 1); chrome.storage.local.set({ savedLinks: links }, renderAll); }
    });
});