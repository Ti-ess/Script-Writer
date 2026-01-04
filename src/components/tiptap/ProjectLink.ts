import { Mark, mergeAttributes } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    projectLink: {
      setProjectLink: (attrs: { path: string }) => ReturnType;
      unsetProjectLink: () => ReturnType;
    };
  }
}

export const ProjectLink = Mark.create({
  name: 'projectLink',

  inclusive: false,

  addAttributes() {
    return {
      path: {
        default: null,
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a[data-project-path]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const path = (HTMLAttributes as any).path as string | null;

    return [
      'a',
      mergeAttributes(HTMLAttributes, {
        'data-project-path': path ?? '',
        href: '#',
        class: 'underline text-blue-300 hover:text-blue-200',
      }),
      0,
    ];
  },

  addCommands() {
    return {
      setProjectLink:
        attrs =>
        ({ chain }) => {
          return chain().setMark(this.name, attrs).run();
        },
      unsetProjectLink:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run();
        },
    };
  },
});
