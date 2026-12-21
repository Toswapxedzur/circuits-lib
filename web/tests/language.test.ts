import assert from 'node:assert/strict'
import test from 'node:test'
import {
  chooseLanguage,
  language,
  localizedCopyLabel,
  resolveLanguage,
  subscribeLanguage,
  t,
} from '../src/i18n'
import { message } from '../src/messages'
import { createProject, working, validateProject } from '../src/history'
import { world } from '../src/worlds'

test('regional defaults respect explicit choices and work without network or location permissions', () => {
  for (const timezone of ['Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Macau', 'Asia/Taipei', 'Asia/Urumqi']) {
    assert.equal(resolveLanguage('auto', 'en-US', timezone), 'zh-CN')
    assert.equal(resolveLanguage('en', 'zh-CN', timezone, 'zh-CN'), 'en')
  }
  assert.equal(resolveLanguage('auto', 'en-US', 'America/New_York', 'zh-CN'), 'zh-CN')
  assert.equal(resolveLanguage('auto', 'zh-Hans', 'Europe/Paris', 'en'), 'zh-CN')
  assert.equal(resolveLanguage('auto', 'en-GB', 'Asia/Shanghai', 'en'), 'en')
  assert.equal(resolveLanguage('auto', 'fr-FR', 'Europe/Paris'), 'en')
  assert.equal(resolveLanguage('zh-CN', 'en-CA', 'America/Toronto', 'en'), 'zh-CN')
})
test('switching locale changes UI strings and system suffixes without modifying saved content', () => {
  const project = createProject(
    world({ title: 'Favorite 中文 LED', mode: '3d', rows: 8, cols: 12, parts: [] }),
  )
  const before = JSON.stringify(project)
  const observed: string[] = []
  const stop = subscribeLanguage(() => observed.push(language()))
  try {
    chooseLanguage('zh-CN')
    assert.equal(t('Open', '打开'), '打开')
    assert.equal(localizedCopyLabel(' copy'), ' 副本')
    assert.equal(message('Error: That branch already exists.'), '该分支已存在。')
    assert.equal(message('Session 设计 1'), 'Session 设计 1')
    validateProject(project)
    assert.equal(working(project).board.title, 'Favorite 中文 LED')
    chooseLanguage('en')
    assert.equal(t('Open', '打开'), 'Open')
    assert.equal(message('That branch already exists.'), 'That branch already exists.')
    assert.equal(JSON.stringify(project), before)
    assert.deepEqual(observed, ['zh-CN', 'en'])
  } finally {
    stop()
    chooseLanguage('auto')
  }
})
