/** That is how that went. Now what? */
import type { Album } from '../play/album'
import type { Moment } from '../story/moments'
import type { Desk, Sheet } from './desk'
import { h } from './dom'
import { photo } from './guide'

export class After implements Sheet {
  readonly root: HTMLElement
  readonly still = true

  constructor(m: Moment, album: Album, desk: Desk, home: () => void, next: (() => void) | null) {
    this.root = h(
      'div',
      { class: 'after', role: 'dialog', 'aria-label': m.caption },
      photo(m, album),
      h('h2', null, 'Nothing else to report.'),
      h(
        'footer',
        null,
        h('button', { class: 'primary', 'data-first': '', onclick: home }, 'Back to this evening'),
        next && h('button', { class: 'plain', onclick: next }, 'The next one'),
        h('button', { class: 'plain', onclick: () => desk.close() }, 'Stay a while'),
      ),
    )
  }
}
