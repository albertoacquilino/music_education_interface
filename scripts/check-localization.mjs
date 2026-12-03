import {
  parseTemplate, TmplAstBoundAttribute, TmplAstBoundText, TmplAstText, TmplAstTextAttribute,
  Conditional, Interpolation, LiteralPrimitive
} from '@angular/compiler';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const locales = ['en', 'it', 'fr', 'es', 'de', 'pt-BR', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'ru', 'ar'];
const literals = new Set(['Music Education Interface', 'C, D, E', 'Do, Re, Mi', 'Hz', 'bpm', 'A4', 'p mf f', 'albertoacquilino@gmail.com']);
const textAttributes = new Set(['alt', 'aria-label', 'title', 'placeholder', 'label', 'okText', 'cancelText']);
const errors = [];
let catalogCount = 0;
let messageCount = 0;

for (const path of filesUnder('src/app')) {
  const source = readFileSync(path, 'utf8');
  if (path.endsWith('.html')) {
    checkTemplate(source, path);
  }
  if (!path.endsWith('.ts') || path.endsWith('.spec.ts')) { continue; }
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  visit(ast);

  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.text === 'template'
        && (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))) {
      checkTemplate(node.initializer.text, path);
    }
    if (ts.isCallExpression(node) && node.expression.text === 'defineCatalog') {
      checkCatalog(node.arguments[0], path);
    }
    ts.forEachChild(node, visit);
  }
}

if (catalogCount === 0) { errors.push('No translation catalogs found'); }
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Localization OK: ${catalogCount} catalog(s), ${messageCount} messages, ${locales.length} locales.`);
}

function* filesUnder(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) { yield* filesUnder(path); }
    else if (entry.isFile()) { yield path; }
  }
}

function checkCatalog(node, path) {
  catalogCount += 1;
  for (const row of node.properties) {
    messageCount += 1;
    const key = row.name.text;
    const messages = new Map();
    for (const value of row.initializer.properties) {
      const language = value.name.text;
      if (messages.has(language) || !locales.includes(language)) {
        errors.push(`${path}: ${key} has duplicate or unexpected locale ${language}`);
      }
      messages.set(language, value.initializer.text);
    }
    const expected = placeholders(messages.get('en') ?? '');
    for (const locale of locales) {
      const message = messages.get(locale);
      if (!message?.trim()) {
        errors.push(`${path}: ${key} is missing for ${locale}`);
      } else if (placeholders(message) !== expected || /[{}]/.test(message.replace(/\{\w+\}/g, ''))) {
        errors.push(`${path}: ${key} has invalid placeholders for ${locale}`);
      }
    }
  }
}

function placeholders(message) {
  return [...message.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort().join(',');
}

function checkTemplate(source, path) {
  const template = parseTemplate(source, path);
  for (const error of template.errors ?? []) { errors.push(String(error)); }
  for (const node of template.nodes) { visit(node); }

  function visit(node) {
    if (node instanceof TmplAstText || node instanceof TmplAstTextAttribute && textAttributes.has(node.name)) {
      checkLiteral(node.value, node);
    }
    if (node instanceof TmplAstBoundText || node instanceof TmplAstBoundAttribute && textAttributes.has(node.name)) {
      checkExpression(node.value.ast, node);
    }
    for (const child of [...(node.attributes ?? []), ...(node.inputs ?? []), ...(node.children ?? [])]) { visit(child); }
  }

  function checkExpression(expression, node) {
    if (expression instanceof Interpolation) {
      for (const fragment of expression.strings) { checkLiteral(fragment, node); }
      for (const value of expression.expressions) { checkExpression(value, node); }
    } else if (expression instanceof Conditional) {
      checkExpression(expression.trueExp, node);
      checkExpression(expression.falseExp, node);
    } else if (expression instanceof LiteralPrimitive && typeof expression.value === 'string') {
      checkLiteral(expression.value, node);
    }
  }

  function checkLiteral(value, node) {
    const text = value.replace(/\s+/g, ' ').trim();
    if (/\p{L}/u.test(text) && !literals.has(text)) {
      errors.push(`${path}:${node.sourceSpan.start.line + 1} has untranslated UI text: ${text}`);
    }
  }
}
