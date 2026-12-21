import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../public/classic.html', import.meta.url), 'utf8')
test('classic HTML scripts parse after project exploration edit', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.ok(blocks.length >= 1)
  for (const [_, source] of blocks) assert.doesNotThrow(() => new vm.Script(source))
})
test('classic credit explorer interactions · fill remaining, add, duplicate, remove, reject over-allocation', () => {
  const start = html.indexOf('function Uy({s:report})')
  const end = html.indexOf('const Hy=[', start)
  const parseStart = html.indexOf('function On(')
  const parseEnd = html.indexOf('const Uv=', parseStart)
  assert.ok(start > 0 && end > start && parseEnd > parseStart)
  const values = [], refs = []
  let cursor = 0, refCursor = 0
  const context = {
    st: {
      createElement: (tag, props, ...children) => ({tag, props: props||{}, children: children.flat()}),
      useState(init){ const n=cursor++; if(!(n in values))values[n]=init;return [values[n],v=>{values[n]=typeof v==='function'?v(values[n]):v}] },
      useRef(init){ const n=refCursor++;refs[n]??={current:init};return refs[n] },
    },
    Gt(cond, msg){if(!cond)throw Error(msg)}, K: String,
    Wt: {registry:'https://example.org/registry',market:'https://example.org/market'},
    Nh:'icon', xo:'icon', Ch:'icon', Au:'icon', Fv:'icon',
  }
  vm.createContext(context)
  vm.runInContext(html.slice(parseStart,parseEnd)+'\n'+html.slice(start,end),context)
  const render=()=>{cursor=0;refCursor=0;return context.Uy({s:{total:73.89655,active:[{}]}})}
  function all(node,predicate){
    if(!node||typeof node!=='object')return []
    return [...(predicate(node)?[node]:[]),...node.children.flatMap(child=>all(child,predicate))]
  }
  const find=(tree,cls)=>all(tree,n=>n.props.className===cls)[0]
  const progress=tree=>all(tree,n=>n.tag==='progress')[0].props.value
  const alert=tree=>all(tree,n=>n.props.role==='alert')[0]
  function set(i,value){all(render(),n=>n.tag==='input')[i].props.onChange({target:{value}})}
  assert.equal(progress(render()),0)
  set(1,'Project One');set(2,'30')
  find(render(),'classic-credit-fill').props.onClick()
  assert.equal(values[1][0].qty,'30')
  assert.ok(progress(render())>40 && progress(render())<41)
  find(render(),'classic-credit-add').props.onClick()
  set(4,'Project Two');set(5,'50')
  const fills=all(render(),n=>n.props.className==='classic-credit-fill')
  fills[1].props.onClick()
  assert.equal(values[1][1].qty,'43.89655')
  assert.equal(alert(render()),undefined)
  assert.ok(Math.abs(progress(render())-100)<1e-10)
  set(6,'51')
  assert.ok(alert(render()))
  set(6,'43.89655')
  set(4,'project one')
  assert.ok(alert(render()))
  const remove=all(render(),n=>n.props['aria-label']==='ลบโครงการ 2')[0]
  remove.props.onClick()
  assert.equal(values[1].length,1)
  assert.equal(alert(render()),undefined)
})
