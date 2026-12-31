import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';
import { ServiceUnavailableError } from '../errors/AppError.js';

export interface StorageService {
  isConfigured(): boolean;
  createPresignedPutUrl(objectKey: string, contentType: string): Promise<string>;
  createPresignedGetUrl(objectKey: string): Promise<string>;
  verifyObjectExists(objectKey: string): Promise<boolean>;
  deleteObject(objectKey: string): Promise<void>;
}

export class S3StorageService implements StorageService {
  private readonly client: S3Client | null;
  private readonly bucket: string;
  private bucketEnsured = false;

  constructor() {
    this.bucket = env.S3_BUCKET;
    if (env.S3_ENDPOINT && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY) {
      this.client = new S3Client({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        forcePathStyle: true,
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      });
    } else {
      this.client = null;
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  private getClient(): S3Client {
    if (!this.client) {
      throw new ServiceUnavailableError('Object storage is not configured');
    }
    return this.client;
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketEnsured) {
      return;
    }
    const client = this.getClient();
    try {
      await client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketEnsured = true;
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.bucketEnsured = true;
    }
  }

  async createPresignedPutUrl(objectKey: string, contentType: string): Promise<string> {
    const client = this.getClient();
    await this.ensureBucket();
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: contentType,
    });
    return getSignedUrl(client, command, { expiresIn: 300 });
  }

  async createPresignedGetUrl(objectKey: string): Promise<string> {
    const client = this.getClient();
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });
    return getSignedUrl(client, command, { expiresIn: 3600 });
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    const client = this.getClient();
    try {
      await client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: objectKey }));
      return true;
    } catch {
      return false;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const client = this.getClient();
    await client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }));
  }
}
