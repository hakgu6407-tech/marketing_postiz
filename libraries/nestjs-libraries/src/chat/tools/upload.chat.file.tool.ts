import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

// Fork (marketing_postiz): ChatGPT hands a file the user attached to the
// conversation to a tool whose input is listed in _meta["openai/fileParams"],
// as { download_url, file_id }. The server fetches it like uploadFromUrlTool
// (same SSRF-safe fetch and size caps), so no API key is involved
@Injectable()
export class UploadChatFileTool implements AgentToolInterface {
  constructor(private _mediaService: MediaService) {}
  name = 'uploadChatFileTool';
  mcpOnly = true;

  run() {
    return createTool({
      id: 'uploadChatFileTool',
      description: `ChatGPT only: upload one image or video the user attached to the conversation into the media library. Call it once per file.
Pass the attached file as "file"; ChatGPT fills in its download_url and file_id. Pass its file name as fileName so you can match the result to the file.
Returns the hosted media { id, path, status, fileName }: use path as an attachment or as the src of an <img> in the content. adjust works as in uploadFromUrlTool.
In other apps, use uploadSessionTool (files in your code sandbox), uploadWidgetTool (files on the user's device) or uploadFromUrlTool (public URLs).`,
      mcp: {
        annotations: {
          title: 'Upload Attached File',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
        _meta: {
          'openai/fileParams': ['file'],
        },
      },
      inputSchema: z.object({
        file: z
          .object({
            download_url: z.string().url(),
            file_id: z.string(),
          })
          .describe('The file the user attached, as ChatGPT passes it'),
        fileName: z
          .string()
          .optional()
          .describe('The name of the attached file, returned as is'),
        adjust: z
          .boolean()
          .optional()
          .describe(
            "Adjust the media to the platforms' limits (resize and re-encode) after the upload. Defaults to false"
          ),
      }),
      outputSchema: z.object({
        id: z.string().optional(),
        path: z.string().optional(),
        status: z.string().optional(),
        fileName: z.string().optional(),
        error: z.string().optional(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        try {
          const org = JSON.parse(
            (context?.requestContext as any)?.get('organization') as string
          );
          const media = await this._mediaService.uploadFromUrl(
            org.id,
            inputData.file.download_url,
            inputData.adjust
          );
          return {
            id: media.id,
            path: media.path,
            status: media.status,
            fileName: inputData.fileName,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return { error: `Failed to upload the attached file: ${message}` };
        }
      },
    });
  }
}
