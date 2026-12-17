import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const root = fileURLToPath(new URL('../', import.meta.url))
const css = readFileSync(join(root,'design/styles.css'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
const tokens = new Set([...css.match(/:root\s*\{([^}]*)\}/)[1].matchAll(/(--[\w-]+)\s*:/g)].map(x=>x[1]))
const color = /#[a-f\d]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\s*\(/i
function reject(file, text) {
  if (color.test(text) || /<[a-z][^>]*\sstyle\s*=(?!=)|\.style\s*[.=]|<style\b|dangerouslySetInnerHTML|\b(?:fill|stroke|color)\s*=\s*["'](?!var\()/i.test(text))
    throw Error('Inline styling or colour literal in '+file)
}
const rules = css.replace(/:root\s*\{[^}]*\}/g,'')
if (color.test(rules)) throw Error('Colour literal outside :root')
for (const [,name] of rules.matchAll(/var\((--[\w-]+)/g)) if (!tokens.has(name)) throw Error('Unknown token '+name)
for (const [,value] of rules.matchAll(/(?:^|[;{])\s*(?:[\w-]*color|background|fill|stroke|outline|border(?:-(?:left|right|top|bottom))?)\s*:\s*([^;}]+)/gm)) {
  if (!/var\(--|^(?:none|0|inherit)$|\bcurrentColor$/.test(value.trim())) throw Error('Expected a design token: '+value)
}
const src=join(root,'web/src')
for (const name of readdirSync(src,{recursive:true})) {
  if (/\.(css|s[ac]ss|less)$/i.test(name)) throw Error('Unexpected stylesheet '+name)
  if (/\.[jt]sx?$/.test(name)) {
    const content=readFileSync(join(src,name),'utf8')
    reject(name,content)
    if (/\.css['"]/.test(content) && !(name==='main.tsx' && content.includes("'../../design/styles.css'"))) throw Error('Unexpected CSS import '+name)
  }
}
reject('index.html',readFileSync(join(root,'web/index.html'),'utf8'))
console.log('UI guard passed')
