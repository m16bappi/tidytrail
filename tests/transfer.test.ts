import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { piecesOf } from '@/lib/transfer'

test('pieces join back into the same text and never split a character', () => {
  const text = 'ab😀cd😀'
  for (const size of [1, 2, 3, 4, 100]) {
    const pieces = piecesOf(text, size)
    assert.equal(pieces.join(''), text)
    for (const piece of pieces) assert.ok(piece.isWellFormed(), `${size}: ${piece}`)
  }
  assert.deepEqual(piecesOf(''), [])
  assert.deepEqual(piecesOf('abcd', 3), ['abc', 'd'])
})
