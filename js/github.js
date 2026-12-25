const username = 'FlamrXD';

// Stops repo text from being read as HTML
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// Normalizes and validates http(s) URLs so javascript: or data: links can't be injected
function normalizeWebsiteUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';

    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        const parsed = new URL(withProtocol);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
        return '';
    } catch {
        return '';
    }
}

function createCard(name, url, description, language, stars, homepage) {
    const safeHomepage = normalizeWebsiteUrl(homepage);

    return `
        <div class="card">
          <span class="md-typescale-title-medium">${escapeHtml(name)}</span>
          <p class="md-typescale-body-medium">${escapeHtml(description || 'No description provided.')}</p>
          <div class="meta">
            ${language ? `<span>${escapeHtml(language)}</span>` : ''}
            ${stars !== undefined ? `<span>★ ${escapeHtml(stars)}</span>` : ''}
          </div>
          <md-divider></md-divider>
          <div class="actions">
            <md-filled-tonal-button href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
              <md-icon slot="icon">open_in_new</md-icon>
              View repo
            </md-filled-tonal-button>
            ${safeHomepage ? `
              <md-outlined-button href="${escapeHtml(safeHomepage)}" target="_blank" rel="noopener noreferrer">
                <md-icon slot="icon">language</md-icon>
                Website
              </md-outlined-button>
            ` : ''}
          </div>
        </div>
      `;
}

// fetch() doesn't throw on 404/403/500, so check the status ourselves
async function getJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} from ${url}`);
    return res.json();
}

const PER_PAGE = 4;
let allRepos = [];
let pinnedRepos = [];
const homepageByFullName = new Map();

function renderPinnedRepos() {
    const container = document.getElementById('pinned-repos');
    if (!pinnedRepos.length) {
        container.innerHTML = '<p>No pinned repositories found.</p>';
        return;
    }

    container.innerHTML = pinnedRepos.map(repo => {
        const owner = repo.author || username;
        const fullName = `${owner}/${repo.name}`.toLowerCase();
        const homepage = repo.website ?? repo.homepage ?? homepageByFullName.get(fullName) ?? '';

        return createCard(
            repo.name,
            `https://github.com/${owner}/${repo.name}`,
            repo.description,
            repo.language,
            repo.stars,
            homepage
        );
    }).join('');
}

async function resolveExternalPinnedHomepages() {
    const missing = pinnedRepos.filter(repo => {
        const owner = repo.author || username;
        const fullName = `${owner}/${repo.name}`.toLowerCase();
        return !(repo.website ?? repo.homepage) && !homepageByFullName.has(fullName);
    });

    if (!missing.length) return;

    await Promise.all(missing.map(async repo => {
        const owner = repo.author || username;
        const fullName = `${owner}/${repo.name}`.toLowerCase();
        try {
            const details = await getJson(`https://api.github.com/repos/${owner}/${repo.name}`);
            homepageByFullName.set(fullName, details.homepage || '');
        } catch {
            homepageByFullName.set(fullName, '');
        }
    }));

    renderPinnedRepos();
}

// 1. Pinned repositories (third-party API)
async function loadPinnedRepos() {
    const container = document.getElementById('pinned-repos');
    try {
        pinnedRepos = await getJson(`https://pinned.berrysauce.dev/get/${username}`);
        renderPinnedRepos();
        await resolveExternalPinnedHomepages();
    } catch (err) {
        container.innerHTML = '<p>Failed to load pinned repositories.</p>';
        console.error(err);
    }
}

function showPage(page) {
    const start = (page - 1) * PER_PAGE;
    document.getElementById('all-repos').innerHTML = allRepos
        .slice(start, start + PER_PAGE)
        .map(repo => createCard(
            repo.name,
            repo.html_url,
            repo.description,
            repo.language,
            repo.stargazers_count,
            repo.homepage
        ))
        .join('');

    const pager = document.getElementById('pager');
    const total = Math.ceil(allRepos.length / PER_PAGE);
    pager.innerHTML = '';
    if (total <= 1) return;

    for (let n = 1; n <= total; n++) {
        const button = document.createElement(n === page ? 'md-filled-button' : 'md-text-button');
        button.textContent = n;
        button.setAttribute('aria-label', `Page ${n}`);
        if (n === page) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => showPage(n));
        pager.appendChild(button);
    }
}

async function loadAllRepos() {
    const container = document.getElementById('all-repos');
    try {
        const repos = await getJson(`https://api.github.com/users/${username}/repos?sort=updated&per_page=100`);

        const ownRepos = repos.filter(repo => !repo.fork);
        for (const repo of repos) {
            const fullName = (repo.full_name || `${username}/${repo.name}`).toLowerCase();
            homepageByFullName.set(fullName, repo.homepage || '');
        }

        if (pinnedRepos.length) {
            renderPinnedRepos();
        }

        if (!ownRepos.length) {
            container.innerHTML = '<p>No public repositories found.</p>';
            return;
        }

        allRepos = ownRepos;
        showPage(1);
    } catch (err) {
        container.innerHTML = '<p>Failed to load repositories.</p>';
        console.error(err);
    }
}

loadPinnedRepos();
loadAllRepos();