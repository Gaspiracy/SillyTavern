import { characters, default_avatar, getThumbnailUrl, selectCharacterById } from '../script.js';
import { groups, openGroupById } from './group-chats.js';
import { eventSource, event_types } from './events.js';

const state = {
    view: 'home',
    filter: 'all',
    query: '',
    selectedKey: '',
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
];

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

function createCharacter() {
    openDrawer('#unimportantYes');
    window.setTimeout(() => clickNative('#rm_button_create'), 80);
}

function createGroup() {
    openDrawer('#unimportantYes');
    window.setTimeout(() => clickNative('#rm_button_group_chats'), 80);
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
    render();
}

function setView(view) {
    state.view = view;
    document.body.classList.toggle('tx-chat-open', view === 'chats');
    if (view === 'create') {
        createCharacter();
        state.view = 'home';
        document.body.classList.remove('tx-chat-open');
    }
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
        button.addEventListener('click', () => {
            if (tool.action) tool.action();
            else openDrawer(tool.target);
        });
        wrap.append(button);
    });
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
        detail.append(open);
        panel.append(detail);
    }
    panel.append(section('Library Tools', 'Same SillyTavern tools, simpler doorway', toolGrid()));
}

function renderMain() {
    const main = document.querySelector('#tx-main');
    if (!main) return;
    const entities = allEntities().filter(matches);
    const all = allEntities();
    main.replaceChildren();

    if (state.view === 'library' || state.view === 'more') {
        main.append(section(state.view === 'library' ? 'Library' : 'More', 'Personas, lorebooks, prompts, extensions, API, import/export, settings', toolGrid()));
        main.append(section('Your Characters', `${all.filter(entity => entity.kind === 'character').length} characters`, grid(entities.filter(entity => entity.kind === 'character'), 'No characters match this view yet.')));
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

    main.append(section('Favorites', 'Starred characters and groups', grid(entities.filter(entity => entity.fav), 'No favorites yet. Star a character in SillyTavern and it will show here.')));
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
}

function buildShell() {
    if (document.querySelector('#transmitter-shell')) return;
    document.body.classList.add('transmitter-shell');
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
    shell.querySelector('#tx-create-top')?.addEventListener('click', createCharacter);
    shell.querySelector('#tx-create-character')?.addEventListener('click', createCharacter);
    shell.querySelector('#tx-create-group')?.addEventListener('click', createGroup);

    render();
}

function scheduleRender() {
    window.requestAnimationFrame(render);
}

buildShell();
eventSource.on(event_types.APP_READY, scheduleRender);
eventSource.on(event_types.CHAT_CHANGED, scheduleRender);
eventSource.on(event_types.CHARACTER_EDITED, scheduleRender);
eventSource.on(event_types.CHARACTER_DELETED, scheduleRender);

const observer = new MutationObserver(scheduleRender);
const characterBlock = document.querySelector('#rm_print_characters_block');
if (characterBlock) observer.observe(characterBlock, { childList: true, subtree: true });

window.setTimeout(render, 600);
window.setTimeout(render, 1800);
