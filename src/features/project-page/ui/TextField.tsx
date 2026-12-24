import { useEffect, useId, useRef, useState } from 'react'
import type { BlockPosition, TextBlock } from '@/entities/journal'
import { readCommand, type BlockKind, type SlashCommand } from '../model/commands'
import { blockLabels, filteredCommands } from './labels'
import { SlashMenu } from './SlashMenu'

type Props = {
  block: TextBlock
  focus: boolean
  insert: (kind: BlockKind, position: BlockPosition) => void
  change: (text: string) => void
}
export function TextField({ block, focus, insert, change }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const menu = useId()
  const [command, setCommand] = useState<SlashCommand>()
  const [active, select] = useState(0)
  const options = command ? filteredCommands(command.query) : []
  // Live queries can deliver older keystrokes while the user is still typing.
  useEffect(() => {
    const input = ref.current
    if (input && input !== document.activeElement) input.value = block.text
  }, [block.text])
  function choose(kind: BlockKind) {
    if (!command) return
    ref.current?.blur()
    setCommand(undefined)
    insert(kind, command.position)
  }
  return (
    <>
      <textarea
        ref={ref}
        autoFocus={focus}
        rows={1}
        placeholder={blockLabels[block.kind]}
        aria-label={blockLabels[block.kind]}
        defaultValue={block.text}
        spellCheck={block.kind !== 'code'}
        aria-controls={command ? menu : undefined}
        aria-activedescendant={options.length ? menu + '-' + active : undefined}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        onBlur={() => setCommand(undefined)}
        onClick={() => setCommand(undefined)}
        onChange={(e) => {
          const { value, selectionStart } = e.currentTarget
          change(value)
          setCommand(block.kind === 'code' ? undefined : readCommand(block.id, value, selectionStart))
          select(0)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (command) {
            if (e.key === 'Escape') {
              e.preventDefault()
              setCommand(undefined)
              return
            }
            if (options.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              select((active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
              return
            }
            if (options.length && e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              choose(options[active])
              return
            }
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Enter'].includes(e.key))
              setCommand(undefined)
          }
          const input = e.currentTarget
          if (
            e.key === 'Enter' &&
            !e.shiftKey &&
            block.kind !== 'code' &&
            input.selectionStart === input.value.length
          ) {
            e.preventDefault()
            insert(block.kind === 'todo' || block.kind === 'bullet' ? block.kind : 'paragraph', {
              id: block.id,
            })
          }
        }}
      />
      {command && ref.current && (
        <SlashMenu anchor={ref.current} id={menu} options={options} active={active} choose={choose} />
      )}
    </>
  )
}
