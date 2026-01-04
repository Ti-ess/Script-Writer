import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'

const RichTextEditor = () => {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Start writing your script...',
      }),
    ],
    content: `
      <h2>Scene 1: The Beginning</h2>
      <p><strong>INT. SPACESHIP COCKPIT - DAY</strong></p>
      <p>The alarm blares. CAPTAIN REYNOLDS wakes up with a start.</p>
      <p><strong>REYNOLDS</strong></p>
      <p>Computer, report!</p>
    `,
    editorProps: {
      attributes: {
        class: 'prose prose-invert max-w-none focus:outline-none min-h-[calc(100vh-150px)]',
      },
    },
  })

  return (
    <div className="editor-container h-full">
      <EditorContent editor={editor} className="h-full" />
    </div>
  )
}

export default RichTextEditor
