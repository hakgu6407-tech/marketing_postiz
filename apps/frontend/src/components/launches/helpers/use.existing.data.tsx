import { createContext, FC, ReactNode, useContext } from 'react';
import { Post as PrismaPost } from '@prisma/client';
import type { PostCreator } from '@gitroom/frontend/components/launches/creation.method.badge';

// fork (marketing_postiz): the editor also gets who created the post
type Post = PrismaPost & { createdBy?: PostCreator };
const ExistingDataContext = createContext({
  integration: '',
  group: undefined as undefined | string,
  posts: [] as Post[],
  settings: {} as any,
  // the other channels the post was created with
  siblings: undefined as
    | undefined
    | {
        integration: string;
        group: string;
        posts: Post[];
        settings: any;
      }[],
});
export const ExistingDataContextProvider: FC<{
  children: ReactNode;
  value: any;
}> = ({ children, value }) => {
  return (
    <ExistingDataContext.Provider value={value}>
      {children}
    </ExistingDataContext.Provider>
  );
};
export const useExistingData = () => useContext(ExistingDataContext);
