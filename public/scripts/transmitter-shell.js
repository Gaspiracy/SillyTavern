import { characters, default_avatar, getThumbnailUrl, selectCharacterById } from '../script.js';
import { groups, openGroupById } from './group-chats.js';
import { eventSource, event_types } from './events.js';

const state = {
    view: 'home',
    filter: 'all',
    query: '',
    selectedKey: '',
    activeTool: '',
};

const toolActions = [
    { id: 'personas', label: 'Personas', icon: 'fa-face-smile', note: 'Your user personas and persona lore.', target: '#persona-management-button > .drawer-toggle' },
    { id: 'lorebooks', label: 'Lorebooks', icon: 'fa-book-atlas', note: 'World Info and lorebook entries.', target: '#WI-SP-button > .drawer-toggle' },
    { id: 'prompts', label: 'Prompts', icon: 'fa-sliders', note: 'AI response configuration and prompt settings.', target: '#ai-config-button > .drawer-toggle' },
    { id: 'formatting', label: 'Formatting', icon: 'fa-font', note: 'Advanced formatting and context controls.', target: '#advanced-formatting-button > .drawer-toggle' },
    { id: 'extensions', label: 'Extensions', icon: 'fa-cubes', note: 'Installed extensions and extras.', target: '#extensions-settings-button > .drawer-toggle' },
    { id: 'api', label: 'API Connections', icon: 'fa-plug-circle-exclamation', note: 'Connect Horde, Gemini, OpenAI-compatible APIs, and more.', target: '#sys-settings-button > .drawer-toggle' },
    { id: 'import', label: 'Import Character', icon: 'fa-file-import', note: 'Import a character card from a file.', action: () => openCharacterPanel('#character_import_button') },
    { id: 'external-import', label: 'External Import', icon: 'fa-cloud-arrow-down', note: 'Import content from an external URL.', action: () => openCharacterPanel('#external_import_button') },
    { id: 'export', label: 'Export Current', icon: 'fa-file-export', note: 'Export the selected character when one is open.', action: () => clickNative('#export_button') },
    { id: 'settings', label: 'Settings', icon: 'fa-user-cog', note: 'User settings, themes, account, and power options.', target: '#user-settings-button > .drawer-toggle' },
    { id: 'backgrounds', label: 'Backgrounds', icon: 'fa-panorama', note: 'Chat backgrounds and scene images.', target: '#backgrounds-drawer-toggle' },
];

const drawerTitles = {
    'left-nav-panel': { title: 'Prompts', toggle: '#ai-config-button > .drawer-toggle' },
    'rm_api_block': { title: 'API Connections', toggle: '#sys-settings-button > .drawer-toggle' },
    'AdvancedFormatting': { title: 'Formatting', toggle: '#advanced-formatting-button > .drawer-toggle' },
    'WorldInfo': { title: 'Lorebooks', toggle: '#WI-SP-button > .drawer-toggle' },
    'user-settings-block': { title: 'Settings', toggle: '#user-settings-button > .drawer-toggle' },
    'Backgrounds': { title: 'Backgrounds', toggle: '#backgrounds-drawer-toggle' },
    'rm_extensions_block': { title: 'Extensions', toggle: '#extensions-settings-button > .drawer-toggle' },
    'PersonaManagement': { title: 'Personas', toggle: '#persona-management-button > .drawer-toggle' },
    'right-nav-panel': { title: 'Characters', toggle: '#unimportantYes' },
};

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function cleanText(value, max = 150) {
    const text = String(value || '')
        .replace(/\{\{[^}]+\}\}/g, '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return '';
    return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text;
}

function parseTime(value) {
    if (!value) return 0;
    if (typeof value === 'number') return value;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function characterAvatar(character) {
    if (!character?.avatar || character.avatar === 'none') return default_avatar;
    return getThumbnailUrl('avatar', character.avatar);
}

function groupAvatar(group) {
    if (group?.avatar_url && /^(https?:|data:|\/)/.test(group.avatar_url)) return group.avatar_url;
    const member = Array.isArray(group?.members) ? group.members[0] : '';
    const character = characters.find(item => item.avatar === member);
    return character ? characterAvatar(character) : default_avatar;
}

function characterEntities() {
    return characters.map((character, index) => {
        const description = cleanText(character?.data?.creator_notes || character?.description || character?.personality || character?.first_mes || 'Open this character in Transmitter AI.');
        return {
            kind: 'character',
            id: index,
            key: `character:${index}`,
            name: character?.name || `Character ${index + 1}`,
            avatar: characterAvatar(character),
            description,
            meta: character?.fav === true || character?.fav === 'true' ? 'Favorite' : 'Character',
            fav: character?.fav === true || character?.fav === 'true',
            last: parseTime(character?.date_last_chat),
            created: parseTime(character?.create_date),
            searchText: `${character?.name || ''} ${description} ${character?.tags || ''}`.toLowerCase(),
        };
    });
}

function groupEntities() {
    return (Array.isArray(groups) ? groups : []).map(group => ({
        kind: 'group',
        id: group.id,
        key: `group:${group.id}`,
        name: group.name || 'Group chat',
        avatar: groupAvatar(group),
        description: cleanText(`${Array.isArray(group.members) ? group.members.length : 0} members in this group chat.`),
        meta: 'Group',
        fav: group.fav === true || group.fav === 'true',
        last: parseTime(group.date_last_chat),
        created: parseTime(group.create_date),
        searchText: `${group.name || ''} group`.toLowerCase(),
    }));
}

function allEntities() {
    return [...characterEntities(), ...groupEntities()];
}

function matches(entity) {
    if (state.query && !entity.searchText.includes(state.query.toLowerCase())) return false;
    if (state.filter === 'favorites') return entity.fav;
    if (state.filter === 'groups') return entity.kind === 'group';
    if (state.filter === 'characters') return entity.kind === 'character';
    return true;
}

function sortedByRecent(entities) {
    return [...entities].sort((a, b) => (b.last || b.created || 0) - (a.last || a.created || 0));
}

function clickNative(selector) {
    const node = document.querySelector(selector);
    if (node) node.click();
    return Boolean(node);
}

function openDrawer(selector) {
    const toggle = document.querySelector(selector);
    if (toggle) toggle.click();
}

function openCharacterPanel(thenSelector = '') {
    openDrawer('#unimportantYes');
    window.setTimeout(() => {
        clickNative('#rm_button_characters');
        if (thenSelector) window.setTimeout(() => clickNative(thenSelector), 80);
    }, 80);
}

function toolById(id) {
    return toolActions.find(tool => tool.id === id);
}

function launchTool(tool) {
    if (!tool) return;
    decorateNativeSurfaces();
    if (tool.action) tool.action();
    else openDrawer(tool.target);
    window.setTimeout(decorateNativeSurfaces, 120);
}

function openTool(tool) {
    state.activeTool = tool.id;
    state.view = 'tool';
    document.body.classList.remove('tx-chat-open');
    render();
    window.setTimeout(() => launchTool(tool), 40);
}

function closeDrawerByToggle(selector) {
    const toggle = document.querySelector(selector);
    if (toggle) toggle.click();
}

function decorateDrawer(drawer) {
    if (!drawer || drawer.dataset.txDecorated === 'true') return;
    const info = drawerTitles[drawer.id] || { title: 'Transmitter AI', toggle: '' };
    drawer.dataset.txDecorated = 'true';
    drawer.classList.add('tx-native-panel');
    const header = el('div', 'tx-panel-header');
    const titleWrap = el('div', 'tx-panel-title');
    titleWrap.append(el('span', 'tx-logo tx-logo-small', '[transmitter ai]'), el('strong', '', info.title));
    const close = el('button', 'tx-panel-close', 'Back');
    close.type = 'button';
    close.addEventListener('click', () => {
        if (info.toggle) closeDrawerByToggle(info.toggle);
        document.body.classList.remove('tx-chat-open');
        if (state.view === 'tool') state.view = 'library';
        render();
    });
    header.append(titleWrap, close);
    drawer.prepend(header);
}

function decorateNativeSurfaces() {
    document.querySelectorAll('.drawer-content').forEach(decorateDrawer);
    document.querySelectorAll('.popup, .popup-content, .toast, .context-menu, .list-group, .select2-dropdown, .ui-widget').forEach(node => node.classList.add('tx-native-surface'));
    document.querySelectorAll('#toast-container .toast').forEach(node => node.classList.add('tx-toast'));
    syncChatHeader();
}

function currentChatEntity() {
    const entities = allEntities();
    return entities.find(entity => entity.key === state.selectedKey) || sortedByRecent(entities)[0];
}

function ensureChatHeader() {
    const sheld = document.querySelector('#sheld');
    const chat = document.querySelector('#chat');
    if (!sheld || !chat || document.querySelector('#tx-chat-header')) return;
    const header = el('div', 'tx-chat-header');
    header.id = 'tx-chat-header';
    header.innerHTML = `
        <button class="tx-chat-back" type="button"><i class="fa-solid fa-arrow-left"></i><span>Library</span></button>
        <div class="tx-chat-identity"><img alt=""><div><strong></strong><small>Transmitter AI chat</small></div></div>
        <div class="tx-chat-actions">
            <button type="button" data-tx-chat-action="character">Character</button>
            <button type="button" data-tx-chat-action="lore">Lore</button>
            <button type="button" data-tx-chat-action="api">API</button>
            <button type="button" data-tx-chat-action="settings">Settings</button>
        </div>
    `;
    sheld.insertBefore(header, chat);
    header.querySelector('.tx-chat-back')?.addEventListener('click', () => setView('home'));
    header.querySelectorAll('[data-tx-chat-action]').forEach(button => {
        button.addEventListener('click', () => {
            const action = button.dataset.txChatAction;
            if (action === 'character') openCharacterPanel();
            if (action === 'lore') openTool(toolById('lorebooks'));
            if (action === 'api') openTool(toolById('api'));
            if (action === 'settings') openTool(toolById('settings'));
        });
    });
}

function syncChatHeader() {
    ensureChatHeader();
    const header = document.querySelector('#tx-chat-header');
    if (!header) return;
    const entity = currentChatEntity();
    const img = header.querySelector('.tx-chat-identity img');
    const name = header.querySelector('.tx-chat-identity strong');
    if (img && entity && img.getAttribute('src') !== entity.avatar) img.src = entity.avatar;
    const nextName = entity?.name || 'Transmitter AI';
    if (name && name.textContent !== nextName) name.textContent = nextName;
}

function createCharacter() {
    decorateNativeSurfaces();
    openDrawer('#unimportantYes');
    window.setTimeout(() => {
        clickNative('#rm_button_create');
        decorateNativeSurfaces();
    }, 80);
}

function createGroup() {
    decorateNativeSurfaces();
    openDrawer('#unimportantYes');
    window.setTimeout(() => {
        clickNative('#rm_button_group_chats');
        decorateNativeSurfaces();
    }, 80);
}

async function openEntity(entity) {
    state.selectedKey = entity.key;
    document.body.classList.add('tx-chat-open');
    state.view = 'chats';
    syncNav();
    if (entity.kind === 'group') {
        await openGroupById(entity.id);
    } else {
        await selectCharacterById(entity.id);
    }
    decorateNativeSurfaces();
    render();
}

function setView(view) {
    state.view = view;
    document.body.classList.remove('tx-chat-open');
    syncNav();
    render();
}

function syncNav() {
    document.querySelectorAll('.tx-nav-btn').forEach(button => {
        button.classList.toggle('active', button.dataset.view === state.view);
    });
}

function card(entity) {
    const button = el('button', 'tx-card');
    button.type = 'button';
    button.dataset.key = entity.key;
    const media = el('div', 'tx-card-media');
    const img = el('img');
    img.src = entity.avatar;
    img.alt = entity.name;
    img.loading = 'lazy';
    media.append(img);
    const body = el('div', 'tx-card-body');
    body.append(el('div', 'tx-card-name', entity.name));
    body.append(el('div', 'tx-card-desc', entity.description || 'Open this character in Transmitter AI.'));
    body.append(el('div', 'tx-card-meta', entity.meta));
    button.append(media, body);
    button.addEventListener('click', () => openEntity(entity));
    return button;
}

function continueCard(entity) {
    const button = el('button', 'tx-continue-card');
    button.type = 'button';
    const img = el('img');
    img.src = entity.avatar;
    img.alt = entity.name;
    img.loading = 'lazy';
    const text = el('span');
    text.append(el('strong', '', entity.name));
    text.append(el('small', 'tx-section-note', entity.kind === 'group' ? 'Group chat' : 'Continue chat'));
    button.append(img, text);
    button.addEventListener('click', () => openEntity(entity));
    return button;
}

function section(title, note, content) {
    const wrap = el('section', 'tx-section');
    const head = el('div', 'tx-section-head');
    head.append(el('h2', '', title));
    if (note) head.append(el('span', 'tx-section-note', note));
    wrap.append(head, content);
    return wrap;
}

function grid(entities, emptyText) {
    if (!entities.length) return el('div', 'tx-empty', emptyText);
    const wrap = el('div', 'tx-card-grid');
    entities.forEach(entity => wrap.append(card(entity)));
    return wrap;
}

function toolGrid() {
    const wrap = el('div', 'tx-tool-grid');
    toolActions.forEach(tool => {
        const button = el('button', 'tx-tool-card');
        button.type = 'button';
        const icon = el('i', `fa-solid ${tool.icon}`);
        button.append(icon, el('strong', '', tool.label), el('span', '', tool.note));
        button.addEventListener('click', () => openTool(tool));
        wrap.append(button);
    });
    return wrap;
}

function chatList(entities) {
    const recent = sortedByRecent(entities);
    if (!recent.length) return el('div', 'tx-empty', 'No chats yet. Create a character or group to start transmitting.');
    const wrap = el('div', 'tx-chat-list');
    recent.forEach(entity => {
        const button = el('button', 'tx-chat-row');
        button.type = 'button';
        const img = el('img');
        img.src = entity.avatar;
        img.alt = entity.name;
        const text = el('span', 'tx-chat-row-text');
        text.append(el('strong', '', entity.name), el('small', '', entity.description || (entity.kind === 'group' ? 'Group chat' : 'Character chat')));
        button.append(img, text, el('span', 'tx-chat-row-meta', entity.kind === 'group' ? 'Group' : 'Chat'));
        button.addEventListener('click', () => openEntity(entity));
        wrap.append(button);
    });
    return wrap;
}

function createPage() {
    const wrap = el('div', 'tx-create-grid');
    const character = el('button', 'tx-create-card');
    character.type = 'button';
    character.append(el('i', 'fa-solid fa-user-plus'), el('strong', '', 'Create Character'), el('span', '', 'Build a new character with Transmitter styling.'));
    character.addEventListener('click', createCharacter);
    const group = el('button', 'tx-create-card');
    group.type = 'button';
    group.append(el('i', 'fa-solid fa-users'), el('strong', '', 'Create Group'), el('span', '', 'Make a group chat where characters can talk together.'));
    group.addEventListener('click', createGroup);
    wrap.append(character, group);
    return wrap;
}

function toolPage(tool) {
    const wrap = el('div', 'tx-tool-page');
    const head = el('div', 'tx-tool-page-head');
    head.append(el('i', `fa-solid ${tool.icon}`));
    const text = el('div');
    text.append(el('h1', '', tool.label), el('p', '', tool.note));
    head.append(text);
    const actions = el('div', 'tx-tool-page-actions');
    const open = el('button', 'tx-primary-btn', `Open ${tool.label}`);
    open.type = 'button';
    open.addEventListener('click', () => launchTool(tool));
    const back = el('button', 'tx-secondary-btn', 'Back to Library');
    back.type = 'button';
    back.addEventListener('click', () => setView('library'));
    actions.append(open, back);
    wrap.append(head, actions, el('div', 'tx-empty', 'This opens the full Transmitter panel for this tool. The controls underneath stay connected to your characters, chats, and settings.'));
    return wrap;
}

function renderRail(entities) {
    const list = document.querySelector('#tx-rail-list');
    if (!list) return;
    list.replaceChildren();
    const recent = sortedByRecent(entities).slice(0, 10);
    if (!recent.length) {
        list.append(el('div', 'tx-empty', 'No chats yet. Create a character to begin.'));
        return;
    }
    recent.forEach(entity => {
        const button = el('button', 'tx-rail-item');
        button.type = 'button';
        button.classList.toggle('active', entity.key === state.selectedKey);
        const img = el('img');
        img.src = entity.avatar;
        img.alt = entity.name;
        const text = el('span');
        text.append(el('strong', '', entity.name));
        text.append(el('small', '', entity.kind === 'group' ? 'Group chat' : 'Character chat'));
        button.append(img, text);
        button.addEventListener('click', () => openEntity(entity));
        list.append(button);
    });
}

function renderToolsPanel(entities) {
    const panel = document.querySelector('#tx-tools-panel');
    if (!panel) return;
    panel.replaceChildren();
    panel.append(el('h2', '', 'Character Details'));
    const selected = entities.find(entity => entity.key === state.selectedKey) || sortedByRecent(entities)[0];
    if (selected) {
        const detail = el('div', 'tx-empty');
        detail.append(el('strong', '', selected.name));
        detail.append(el('p', '', selected.description || 'Open the character panel for full details.'));
        const open = el('button', 'tx-primary-btn', selected.kind === 'group' ? 'Open Group' : 'Continue Chat');
        open.type = 'button';
        open.addEventListener('click', () => openEntity(selected));
        const edit = el('button', 'tx-secondary-btn', 'Edit Character');
        edit.type = 'button';
        edit.addEventListener('click', () => openCharacterPanel());
        const lore = el('button', 'tx-secondary-btn', 'Lorebooks');
        lore.type = 'button';
        lore.addEventListener('click', () => openTool(toolById('lorebooks')));
        detail.append(open, edit, lore);
        panel.append(detail);
    }
    panel.append(section('Library Tools', 'Transmitter panels for every heavy tool', toolGrid()));
}

function renderMain() {
    const main = document.querySelector('#tx-main');
    if (!main) return;
    const entities = allEntities().filter(matches);
    const all = allEntities();
    main.replaceChildren();

    if (state.view === 'tool') {
        const tool = toolById(state.activeTool) || toolActions[0];
        main.append(toolPage(tool));
        main.append(section('All Tools', 'Every heavy tool in Transmitter style', toolGrid()));
        return;
    }

    if (state.view === 'chats') {
        main.append(section('Chats', 'Recent conversations first', chatList(entities)));
        return;
    }

    if (state.view === 'create') {
        main.append(section('Create', 'Start something new', createPage()));
        main.append(section('Import', 'Bring existing characters into Transmitter AI', toolGrid()));
        return;
    }

    if (state.view === 'library' || state.view === 'more') {
        main.append(section(state.view === 'library' ? 'Library' : 'More', 'Personas, lorebooks, prompts, extensions, API, import/export, settings', toolGrid()));
        main.append(section('Your Characters', `${all.filter(entity => entity.kind === 'character').length} characters`, grid(entities.filter(entity => entity.kind === 'character'), 'No characters match this view yet.')));
        main.append(section('Groups', 'Group chats and multi-character scenes', grid(entities.filter(entity => entity.kind === 'group'), 'No groups yet. Create a group from the Create tab.')));
        return;
    }

    const hero = el('div', 'tx-hero');
    hero.append(el('h1', '', 'Character Library'));
    main.append(hero);

    const chips = el('div', 'tx-chips');
    [
        ['all', 'Continue'],
        ['favorites', 'Favorites'],
        ['characters', 'Your Characters'],
        ['groups', 'Groups'],
        ['recent', 'Recently Added'],
    ].forEach(([value, label]) => {
        const chip = el('button', 'tx-chip', label);
        chip.type = 'button';
        chip.classList.toggle('active', state.filter === value || (value === 'recent' && state.filter === 'all'));
        chip.addEventListener('click', () => {
            state.filter = value === 'recent' ? 'all' : value;
            render();
        });
        chips.append(chip);
    });
    main.append(chips);

    const continueEntities = sortedByRecent(entities).slice(0, 8);
    const continueRow = el('div', 'tx-continue-row');
    if (continueEntities.length) continueEntities.forEach(entity => continueRow.append(continueCard(entity)));
    else continueRow.append(el('div', 'tx-empty', 'No recent chats yet. Pick a character below or create one.'));
    main.append(section('Continue', 'Pick up where you left off', continueRow));

    main.append(section('Favorites', 'Starred characters and groups', grid(entities.filter(entity => entity.fav), 'No favorites yet. Star a character in Transmitter AI and it will show here.')));
    main.append(section('Your Characters', `${entities.filter(entity => entity.kind === 'character').length} shown`, grid(entities.filter(entity => entity.kind === 'character'), 'No characters found. Create or import one to get started.')));
    main.append(section('Groups', 'Group chats stay available', grid(entities.filter(entity => entity.kind === 'group'), 'No groups yet. Create a group when you want characters talking together.')));
    main.append(section('Recently Added', 'Newest first', grid(sortedByRecent(entities).slice(0, 12), 'Nothing recent yet.')));
}

function render() {
    const entities = allEntities();
    renderRail(entities);
    renderToolsPanel(entities);
    renderMain();
    syncNav();
    decorateNativeSurfaces();
}

function buildShell() {
    if (document.querySelector('#transmitter-shell')) return;
    document.body.classList.add('transmitter-shell');
    document.body.classList.remove('tx-chat-open');
    document.title = 'Transmitter AI';

    const shell = el('div');
    shell.id = 'transmitter-shell';
    shell.innerHTML = `
        <div class="tx-layout">
            <aside class="tx-desktop-rail" aria-label="Chats and create">
                <div class="tx-logo">[transmitter ai]</div>
                <div class="tx-rail-title">Ongoing Chats</div>
                <div id="tx-rail-list" class="tx-rail-list"></div>
                <div class="tx-rail-actions">
                    <button id="tx-create-character" class="tx-primary-btn" type="button">+ Create Character</button>
                    <button id="tx-create-group" class="tx-secondary-btn" type="button">+ Create Group</button>
                </div>
            </aside>
            <header class="tx-header">
                <div class="tx-logo">[transmitter ai]</div>
                <label class="tx-search"><i class="fa-solid fa-magnifying-glass"></i><input id="tx-search-input" type="search" placeholder="Search characters..." autocomplete="off"></label>
                <button id="tx-create-top" class="tx-create-btn" type="button">Create</button>
            </header>
            <main id="tx-main" class="tx-main"></main>
            <aside id="tx-tools-panel" class="tx-desktop-tools" aria-label="Character details and tools"></aside>
        </div>
    `;
    document.body.append(shell);

    const nav = el('nav', 'tx-bottom-nav');
    nav.setAttribute('aria-label', 'Transmitter AI');
    [
        ['home', 'Home', 'fa-house'],
        ['chats', 'Chats', 'fa-comment'],
        ['create', 'Create', 'fa-plus'],
        ['library', 'Library', 'fa-book-open'],
        ['more', 'More', 'fa-ellipsis'],
    ].forEach(([view, label, icon]) => {
        const button = el('button', 'tx-nav-btn');
        button.type = 'button';
        button.dataset.view = view;
        button.append(el('i', `fa-solid ${icon}`), el('span', '', label));
        button.addEventListener('click', () => setView(view));
        nav.append(button);
    });
    document.body.append(nav);

    shell.querySelector('#tx-search-input')?.addEventListener('input', event => {
        state.query = event.target.value.trim();
        const nativeSearch = document.querySelector('#character_search_bar');
        if (nativeSearch) {
            nativeSearch.value = state.query;
            nativeSearch.dispatchEvent(new Event('input', { bubbles: true }));
        }
        render();
    });
    shell.querySelector('#tx-create-top')?.addEventListener('click', () => setView('create'));
    shell.querySelector('#tx-create-character')?.addEventListener('click', createCharacter);
    shell.querySelector('#tx-create-group')?.addEventListener('click', createGroup);

    try {
        render();
    } catch (error) {
        console.error('Transmitter AI initial render failed; keeping shell visible', error);
    }
}

function scheduleRender() {
    window.requestAnimationFrame(() => {
        try {
            if (!document.querySelector('#transmitter-shell')) buildShell();
            else render();
        } catch (error) {
            console.error('Transmitter AI render failed', error);
        }
    });
}

try {
    buildShell();
    // The shell covers the viewport, so SillyTavern's black preloader no
    // longer needs to hide unstyled content. Remove it so a slow init
    // cannot leave a blank black screen after sign-in.
    document.getElementById('preloader')?.remove();
} catch (error) {
    console.error('Transmitter AI shell failed to build', error);
    if (!document.querySelector('#transmitter-shell')) {
        document.querySelector('.tx-bottom-nav')?.remove();
        document.body.classList.remove('transmitter-shell', 'tx-chat-open');
    } else {
        document.getElementById('preloader')?.remove();
    }
}
eventSource.on(event_types.APP_READY, scheduleRender);
eventSource.on(event_types.CHAT_CHANGED, scheduleRender);
eventSource.on(event_types.CHARACTER_EDITED, scheduleRender);
eventSource.on(event_types.CHARACTER_DELETED, scheduleRender);

const observer = new MutationObserver(scheduleRender);
const characterBlock = document.querySelector('#rm_print_characters_block');
if (characterBlock) observer.observe(characterBlock, { childList: true, subtree: true });

const surfaceObserver = new MutationObserver(() => decorateNativeSurfaces());
surfaceObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

window.setTimeout(render, 600);
window.setTimeout(render, 1800);
