#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const CLEAN_CONTENT_REGEX = {
  comments: /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
  templateLiterals: /`[\s\S]*?`/g,
  strings: /'[^']*'|"[^"]*"/g,
  jsxExpressions: /\{.*?\}/g,
  htmlEntities: {
    quot: /&quot;/g,
    amp: /&amp;/g,
    lt: /&lt;/g,
    gt: /&gt;/g,
    apos: /&apos;/g
  }
};

const EXTRACTION_REGEX = {
  helmet: /<Helmet[^>]*?>([\s\S]*?)<\/Helmet>/i,
  helmetTest: /<Helmet[\s\S]*?<\/Helmet>/i,
  title: /<title[^>]*?>([\s\S]*?)<\/title>/i,
  description: /<meta[^>]*?name=["']description["'][^>]*?content=["']([\s\S]*?)["'][^>]*?>|<meta[^>]*?content=["']([\s\S]*?)["'][^>]*?name=["']description["'][^>]*?>/i
};

function cleanContent(content) {
  return content
    .replace(CLEAN_CONTENT_REGEX.comments, '')
    .replace(CLEAN_CONTENT_REGEX.templateLiterals, '""')
    .replace(CLEAN_CONTENT_REGEX.strings, '""');
}

function cleanText(text) {
  if (!text) return text;
  
  return text
    .replace(CLEAN_CONTENT_REGEX.jsxExpressions, '')
    .replace(CLEAN_CONTENT_REGEX.htmlEntities.quot, '"')
    .replace(CLEAN_CONTENT_REGEX.htmlEntities.amp, '&')
    .replace(CLEAN_CONTENT_REGEX.htmlEntities.lt, '<')
    .replace(CLEAN_CONTENT_REGEX.htmlEntities.gt, '>')
    .replace(CLEAN_CONTENT_REGEX.htmlEntities.apos, "'")
    .trim();
}

const PRIVATE_ROUTE_PREFIXES = [
  '/admin',
  '/profissional',
  '/paciente',
  '/area-do-paciente',
  '/faturamento-mensal',
  '/criar-usuarios',
  '/pagamento-simulado',
  '/sala-espera',
  '/minhas-inscricoes',
  '/checkout',
  '/redefinir-senha',
  '/recuperar-senha'
];

function isPublicRoute(routePath) {
  if (!routePath || routePath === '*' || routePath.includes(':')) return false;
  return !PRIVATE_ROUTE_PREFIXES.some((prefix) => routePath.startsWith(prefix));
}

function extractRoutes(appJsxPath) {
  if (!fs.existsSync(appJsxPath)) return new Map();

  try {
    const content = fs.readFileSync(appJsxPath, 'utf8');
    const routes = new Map();
    const routeStartPattern = /<Route\s+path=["']([^"']+)["']\s+element=\{/g;

    for (const match of content.matchAll(routeStartPattern)) {
      const rawPath = match[1];
      if (!isPublicRoute(rawPath)) continue;

      let idx = match.index + match[0].length;
      let depth = 1;
      while (idx < content.length && depth > 0) {
        if (content[idx] === '{') depth++;
        else if (content[idx] === '}') depth--;
        idx++;
      }
      const elementBody = content.slice(match.index + match[0].length, idx - 1);
      if (elementBody.includes('<Navigate')) continue;
      if (elementBody.includes('<ProtectedRoute')) continue;

      const componentMatches = [...elementBody.matchAll(/<([A-Z]\w*)\b/g)]
        .map((m) => m[1])
        .filter((name) => name !== 'PageErrorBoundary' && name !== 'ProtectedRoute');

      const componentName = componentMatches[0];
      if (!componentName) continue;

      const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
      if (!routes.has(componentName)) {
        routes.set(componentName, normalizedPath);
      }
    }

    return routes;
  } catch (error) {
    return new Map();
  }
}

function findReactFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(jsx|tsx|js)$/.test(entry.name))
    .map((entry) => path.join(dir, entry.name));
}

function extractHelmetData(content, filePath, routes) {
  const helmetMatch = content.match(EXTRACTION_REGEX.helmet);
  if (!helmetMatch) return null;
  
  const helmetContent = helmetMatch[1];
  const titleMatch = helmetContent.match(EXTRACTION_REGEX.title);
  const descMatch = helmetContent.match(EXTRACTION_REGEX.description);
  
  const title = cleanText(titleMatch?.[1]);
  const description = cleanText(descMatch?.[1] || descMatch?.[2]);
  
  const fileName = path.basename(filePath, path.extname(filePath));
  if (!routes.size || !routes.has(fileName)) {
    return null;
  }
  const url = routes.get(fileName);
  
  return {
    url,
    title: title || fileName.replace(/Page$/, ''),
    description: (description || 'Atendimento psicológico online Doxologos').replace(/\s+/g, ' ').trim()
  };
}

function generateFallbackUrl(fileName) {
  const cleanName = fileName.replace(/Page$/, '').toLowerCase();
  return cleanName === 'app' ? '/' : `/${cleanName}`;
}

function generateLlmsTxt(pages) {
  const sortedPages = pages.sort((a, b) => a.title.localeCompare(b.title));
  const pageEntries = sortedPages.map(page => 
    `- [${page.title}](${page.url}): ${page.description}`
  ).join('\n');
  
  return `## Pages\n${pageEntries}`;
}

function ensureDirectoryExists(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function processPageFile(filePath, routes) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return extractHelmetData(content, filePath, routes);
  } catch (error) {
    console.error(`❌ Error processing ${filePath}:`, error.message);
    return null;
  }
}

function main() {
  const pagesDir = path.join(process.cwd(), 'src', 'pages');
  const appJsxPath = path.join(process.cwd(), 'src', 'App.jsx');

  let pages = [];
  
  if (!fs.existsSync(pagesDir)) {
    pages.push(processPageFile(appJsxPath, []));
  } else {
    const routes = extractRoutes(appJsxPath);
    const reactFiles = findReactFiles(pagesDir);

    pages = reactFiles
      .map(filePath => processPageFile(filePath, routes))
      .filter(Boolean);
    
    if (pages.length === 0) {
      console.error('❌ No pages with Helmet components found!');
      process.exit(1);
    }
  }


  const llmsTxtContent = generateLlmsTxt(pages);
  const outputPath = path.join(process.cwd(), 'public', 'llms.txt');
  
  ensureDirectoryExists(path.dirname(outputPath));
  fs.writeFileSync(outputPath, llmsTxtContent, 'utf8');
}

const isMainModule = process.argv[1]
  ? import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
  : false;

if (isMainModule) {
  main();
}
