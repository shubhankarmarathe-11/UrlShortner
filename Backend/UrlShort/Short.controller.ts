import type { Request, Response } from "express";
import { UrlModel } from "./Sorting.model.js";
import {
  EntryService,
  GetAllLinks,
  UpdateAnalytics,
  FetchAnalyticsService,
  DeleteLinkService,
} from "./Sorting.services.js";
import { RedisCli, subscriber } from "./config/redis.js";
import { UAParser } from "ua-parser-js";
import axios, { AxiosHeaders } from 'axios'
import { pipeline } from 'stream/promises'

export async function CreateEntry(req: Request, res: Response) {
  try {
    let { name, slug, longlink, expiretime, userId } = req.body;

    console.log("userIdcreate", userId);

    const Insert = await EntryService({
      name: name,
      slug: slug,
      expiretime: new Date(expiretime),
      longlink: longlink,
      userId: userId,
    });

    if (Insert.mess == "transaction error") {
      await RedisCli.del(`${req.ip}newentry`);
      return res.status(500).send("server error please try again");
    }
    if (Insert.mess == "not connected") {
      await RedisCli.del(`${req.ip}newentry`);
      return res.status(500).send("server error please try again");
    }

    await RedisCli.del(`${req.ip}newentry`);
    return res.status(201).send(Insert.mess);
  } catch (error) {
    console.error(error);
    await RedisCli.del(`${req.ip}newentry`);
    return res.status(500).send("server error please try again");
  }
}

export async function GetLinksController(req: Request, res: Response) {
  try {
    let userId = String(req.params.userId);
    console.log(userId);

    const FetchAllLinks = await GetAllLinks({
      userId: userId,
    });

    if (FetchAllLinks.mess == "transaction error")
      return res.status(500).send("server error please try again");

    if (FetchAllLinks.mess == "Data not Found")
      return res.status(404).send("no data available");

    const sanitizedLinks = Array.isArray(FetchAllLinks.data)
      ? FetchAllLinks.data.map((doc: any) => {
        const item =
          typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
        if (
          typeof item.LongUrl === "string" &&
          /\/api\/file\/download_file\//i.test(item.LongUrl)
        ) {
          item.LongUrl = "protected-file-share";
          item.isProtectedFile = true;
        }
        return item;
      })
      : FetchAllLinks.data;

    return res.status(200).send({ data: sanitizedLinks });
  } catch (error) {
    console.error(error);
    return res.status(500).send("server error please try again");
  }
}

export async function RedirectController(req: Request, res: Response) {
  try {
    const parser = new UAParser(req.headers["user-agent"]);

    if (req.analytics_id == undefined)
      return res.status(401).send("link expired");

    const result = parser.getResult();

    const analytics = {
      userip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,

      clickedAt: new Date(),

      userAgent: req.headers["user-agent"],

      country: null, // later via geo service
      city: null,

      browser: result.browser.name,

      os: result.os.name,

      deviceType: result.device.type || "desktop",

      referer: req.headers["referer"] || null,

      utmSource: req.query.utm_source,

      utmMedium: req.query.utm_medium,

      utmCampaign: req.query.utm_campaign,

      responseTimeMs: null,

      isUnique: false,
    };

    const UpdateIt = await UpdateAnalytics({
      analyticsId: String(req.analytics_id),
      dataObj: analytics,
    });

    if (UpdateIt.status == false)
      return res.status(500).send("server error please try again");

    // res.setHeader("X-Custom-Header", "my-value");
    return res.status(302).redirect(String(req.LongURL));
  } catch (error) {
    console.error(error);
    return res.status(500).send("server error please try again");
  }
}

export async function RedirectFileController(req: Request, res: Response) {
  try {
    const parser = new UAParser(req.headers["user-agent"]);

    if (req.analytics_id == undefined)
      return res.status(401).send("link expired");

    const result = parser.getResult();

    const analytics = {
      userip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,

      clickedAt: new Date(),

      userAgent: req.headers["user-agent"],

      country: null, // later via geo service
      city: null,

      browser: result.browser.name,

      os: result.os.name,

      deviceType: result.device.type || "desktop",

      referer: req.headers["referer"] || null,

      utmSource: req.query.utm_source,

      utmMedium: req.query.utm_medium,

      utmCampaign: req.query.utm_campaign,

      responseTimeMs: null,

      isUnique: false,
    };

    const UpdateIt = await UpdateAnalytics({
      analyticsId: String(req.analytics_id),
      dataObj: analytics,
    });

    if (UpdateIt.status == false)
      return res.status(500).send("server error please try again");

    // res.setHeader("X-Custom-Header", "my-value");

    let Fileresponse = await axios.get(String(req.LongURL), {
      responseType: "stream",
    })

    res.setHeader(
      "Content-Type",
      String(Fileresponse.headers["content-type"] || "application/octet-stream")
    );

    if (Fileresponse.headers["content-disposition"]) {
      res.setHeader(
        "Content-Disposition",
        String(Fileresponse.headers["content-disposition"])
      );
    }

    if (Fileresponse.headers["content-length"]) {
      res.setHeader(
        "Content-Length",
        String(Fileresponse.headers["content-length"])
      );
    }

    await pipeline(Fileresponse.data, res);


    // return res.status(302).redirect(String(req.LongURL));



  } catch (error: any) {
    console.error(error);
    if (!res.headersSent) {
      return res.status(500).send("File download failed");
    }
    // return res.status(500).send("server error please try again");
  }
}

export async function FetchAnalyticsController(req: Request, res: Response) {
  try {
    let { analytics_id } = req.params;
    const Fetch = await FetchAnalyticsService({ analyticsId: analytics_id });

    if (Fetch.mess == "mongodb eror")
      return res.status(500).send("server error please try again");

    if (Fetch.mess == "not found")
      return res.status(404).send("data not found");

    return res.status(200).send({ data: Fetch });
  } catch (error) {
    console.error(error);
    return res.status(500).send("server error please try again");
  }
}

export async function DeleteLinkController(req: Request, res: Response) {
  try {
    let { link_id } = req.params;

    if ((await RedisCli.get(`${req.ip}deletelink`)) != null)
      return res.status(401).send("in progress");

    await RedisCli.set(`${req.ip}deletelink`, "true");

    const Deletelink = await DeleteLinkService({ linkId: String(link_id) });

    if (Deletelink.status == false) {
      await RedisCli.del(`${req.ip}deletelink`);
      return res.status(500).send("server error please try again");
    }

    if (Deletelink.mess == "Data not found") {
      await RedisCli.del(`${req.ip}deletelink`);
      return res.status(404).send("data not found");
    }

    await RedisCli.del(`${req.ip}deletelink`);
    return res.status(201).send("Link removed");
  } catch (error) {
    console.error(error);
    return res.status(500).send("server error please try again");
  }
}
