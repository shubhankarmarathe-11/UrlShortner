import { RedisCli } from "./config/redis.js";
import { UrlModel, LinkAnalyticsModel } from "./Sorting.model.js";
import { db, client } from "./config/mongoconfig.js";
import { ObjectId } from "mongodb";

export async function EntryService({
  name,
  slug,
  userId,
  longlink,
  expiretime,
}: {
  name: string;
  slug: string;
  userId: string;
  longlink: string;
  expiretime: object;
}) {
  const urlcolletion = await db.collection("urlmodels");
  const urlanalyticcollection = await db.collection("linkanalyticsmodels");

  const session = client.startSession();
  try {
    await session.startTransaction();

    const InsetDoc = await urlcolletion.insertOne(
      {
        Name: name,
        LongUrl: longlink,
        UserId: userId,
        Slug: slug,
        expireAt: expiretime,
      },
      { session: session },
    );
    await urlcolletion.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 });

    const analytics = await urlanalyticcollection.insertOne(
      {
        LinkId: InsetDoc.insertedId,
        userId: userId,
        expireAt: expiretime,
      },
      { session: session },
    );

    await urlanalyticcollection.createIndex(
      { expireAt: 1 },
      { expireAfterSeconds: 0 },
    );

    await session.commitTransaction();
    await session.endSession();

    const exdatetime: any = new Date(String(expiretime));
    const current: any = new Date();

    const remainingSeconds = Math.floor((exdatetime - current) / 1000);

    await RedisCli.hset(`${slug}`, {
      link_id: InsetDoc.insertedId,
      analytics_id: analytics.insertedId,
      longlink: longlink,
    });

    await RedisCli.expire(`${slug}`, remainingSeconds);

    return { status: true, mess: "Data inserted" };
  } catch (error) {
    console.error(error);
    await session.abortTransaction();
    await session.endSession();
    return { status: false, mess: "transaction error" };
  }
}

export async function GetAllLinks({ userId }: { userId: string }) {
  try {
    const Fetch = await UrlModel.find({ UserId: userId });

    if (Fetch.length == 0)
      return { status: true, mess: "Data not Found", data: null };

    return { status: true, mess: "Data Found", data: Fetch };
  } catch (error) {
    console.error(error);
    return { status: false, mess: "transaction error", data: null };
  }
}

export async function FetchDataWithSlug({ slug }: { slug: string }) {
  try {
    const FetchData = await UrlModel.findOne({ Slug: slug });
    console.log(FetchData);

    if (FetchData == null)
      return { status: true, mess: "Link Expired", data: null };

    return { status: true, mess: "link active", data: FetchData };
  } catch (error) {
    console.error(error);
    return { status: false, mess: "mongodb eror", data: null };
  }
}

export async function UpdateAnalytics({
  analyticsId,
  dataObj,
}: {
  analyticsId: string;
  dataObj: object;
}) {
  try {
    const Update = await LinkAnalyticsModel.findOne({ _id: analyticsId });

    if (Update == null) return { status: false, mess: "not found" };

    await Update.ClickedCount++;

    await Update.Data?.push(dataObj);

    await Update.save();

    return { status: true, mess: "updated" };
  } catch (error) {
    console.error(error);
    return { status: false, mess: "mongodb eror" };
  }
}

export async function FetchAnalyticsService({
  analyticsId,
}: {
  analyticsId: string | string[];
}) {
  try {
    const Find = await LinkAnalyticsModel.findOne({ LinkId: analyticsId });

    if (Find == null) return { status: false, mess: "not found" };

    return { status: true, mess: "updated", data: Find };
  } catch (error) {
    console.error(error);
    return { status: false, mess: "mongodb eror" };
  }
}

export async function DeleteLinkService({ linkId }: { linkId: string }) {
  const urlcolletion = await db.collection("urlmodels");
  const urlanalyticcollection = await db.collection("linkanalyticsmodels");

  const session = client.startSession();
  try {
    await session.startTransaction();

    const Find = await urlcolletion.findOne(
      { _id: new ObjectId(linkId) },
      { session: session },
    );

    if (Find == null) {
      await session.endSession();
      return { status: true, mess: "Data not found" };
    }

    await urlanalyticcollection.deleteOne(
      { LinkId: new ObjectId(linkId) },
      { session: session },
    );

    await urlcolletion.deleteOne(
      { _id: new ObjectId(linkId) },
      { session: session },
    );

    await session.commitTransaction();
    await session.endSession();

    await RedisCli.del(`${Find.UserId}:${Find.Slug}`);

    return { status: true, mess: "Link Removed" };
  } catch (error) {
    console.error(error);
    await session.abortTransaction();
    await session.endSession();
    return { status: false, mess: "transaction error" };
  }
}

export async function DeleteAccountData({ userId }: { userId: string }) {
  const urlcolletion = await db.collection("urlmodels");
  const urlanalyticcollection = await db.collection("linkanalyticsmodels");

  const session = client.startSession();
  try {
    await session.startTransaction();

    const Find: any = await urlcolletion.find(
      { UserId: userId },
      { session: session },
    );

    if (Find == null || Find.length == 0) {
      await session.endSession();
      return { status: true, mess: "Data not found" };
    }

    await urlanalyticcollection.deleteMany(
      { userId: userId },
      { session: session },
    );

    await urlcolletion.deleteMany({ UserId: userId }, { session: session });

    await session.commitTransaction();
    await session.endSession();

    return { status: true, mess: "Account Data Removed" };
  } catch (error) {
    console.error(error);
    await session.abortTransaction();
    await session.endSession();
    return { status: false, mess: "transaction error" };
  }
}
