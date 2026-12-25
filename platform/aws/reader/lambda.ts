// Where AWS Lambda starts, once for each upload to the bucket.
import { readUpload } from "./reading.ts";

type Event = {
  Records: {
    awsRegion: string;
    s3: { bucket: { name: string }; object: { key: string } };
  }[];
};
const of = (name: string) => {
  const value = process.env[name];
  if (!value) throw Error("Missing " + name);
  return value;
};

export async function handler(event: Event) {
  for (const { awsRegion, s3 } of event.Records) {
    const settings = {
      server: of("SERVER"),
      key: of("READER_KEY"),
      storage: `https://${s3.bucket.name}.s3.${awsRegion}.amazonaws.com`,
      keys: {
        id: of("AWS_ACCESS_KEY_ID"),
        secret: of("AWS_SECRET_ACCESS_KEY"),
        token: process.env.AWS_SESSION_TOKEN,
        region: awsRegion,
      },
    };
    const path = decodeURIComponent(s3.object.key.replaceAll("+", " "));
    // One word. No names, addresses or hashes in the log.
    console.log(await readUpload(path, settings));
  }
}
