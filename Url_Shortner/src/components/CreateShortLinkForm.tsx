import { useState } from "react";
import axios from "axios";
import { Calendar, Hash, Link2, Lock, Plus, Shuffle, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SHORT_URL, getErrorMessage } from "@/lib/api";
import { generateRandomSlug } from "@/lib/utils";

interface CreateShortLinkFormProps {
  initialName?: string;
  initialUrl?: string;
  hideLongUrl?: boolean;
  submitLabel?: string;
  onSuccess: () => void;
  onAlert: (status: boolean, title: string, desc: string) => void;
  onCancel?: () => void;
}

export function CreateShortLinkForm({
  initialName = "",
  initialUrl = "",
  hideLongUrl = false,
  submitLabel = "Create Short Link",
  onSuccess,
  onAlert,
  onCancel,
}: CreateShortLinkFormProps) {
  const blockOlddate = new Date().toISOString().slice(0, 16);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkData, setLinkData] = useState(() => ({
    name: initialName,
    longlink: initialUrl,
    slug: initialUrl ? generateRandomSlug() : "",
    datetime: "",
  }));

  const handleUrlChange = (newUrl: string) => {
    setLinkData((prev) => {
      const shouldAutoGenerate = newUrl.trim().length > 0 && !prev.slug.trim();
      return {
        ...prev,
        longlink: newUrl,
        slug: shouldAutoGenerate ? generateRandomSlug() : prev.slug,
      };
    });
  };

  const handleGenerateRandomSlug = () => {
    setLinkData((prev) => ({ ...prev, slug: generateRandomSlug() }));
  };

  async function handleSubmit() {
    if (
      !linkData.name.trim() ||
      !linkData.longlink.trim() ||
      !linkData.slug.trim()
    ) {
      onAlert(
        true,
        "Missing Fields",
        "Please provide link name, destination URL, and custom slug.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const expireDate = linkData.datetime
        ? new Date(linkData.datetime).toISOString()
        : null;

      const res = await axios.post(
        `${SHORT_URL}/api/short/link`,
        {
          name: linkData.name.trim(),
          slug: linkData.slug.trim(),
          longlink: linkData.longlink.trim(),
          expiretime: expireDate,
        },
        { withCredentials: true },
      );

      if (res.status === 201 || res.status === 200) {
        setLinkData({ name: "", datetime: "", longlink: "", slug: "" });
        onAlert(true, "Success", "Short link created successfully!");
        onSuccess();
      }
    } catch (error: unknown) {
      onAlert(
        true,
        "Please try again",
        getErrorMessage(error, "Failed to create link"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
      className="space-y-5"
    >
      {/* Link Name */}
      <div className="space-y-1.5">
        <label className="text-xs sm:text-sm font-semibold text-slate-700 flex items-center gap-1.5">
          <Tag className="w-4 h-4 text-indigo-500" />
          <span>Link Name</span>
        </label>
        <Input
          type="text"
          placeholder="e.g. Portfolio Resume, Campaign Landing Page"
          value={linkData.name}
          onChange={(e) => {
            setLinkData((prev) => ({ ...prev, name: e.target.value }));
          }}
          className="h-12 px-4 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:border-indigo-500 transition-all"
          required={true}
        />
      </div>

      {/* Long URL (hidden when sharing an uploaded file so real URL is not exposed) */}
      {hideLongUrl ? (
        <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-indigo-700">
          <Lock className="w-4 h-4 text-indigo-500 shrink-0" />
          <span>
            Target file download link is protected and hidden from the URL
            shortener.
          </span>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label className="text-xs sm:text-sm font-semibold text-slate-700 flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-indigo-500" />
            <span>Destination Long URL</span>
          </label>
          <Input
            type="url"
            placeholder="https://example.com/your-destination-link"
            value={linkData.longlink}
            onChange={(e) => handleUrlChange(e.target.value)}
            className="h-12 px-4 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:border-indigo-500 transition-all"
            required={true}
          />
        </div>
      )}

      {/* Slug & Date Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Slug Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs sm:text-sm font-semibold text-slate-700 flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-indigo-500" />
              <span>Custom Slug / Alias</span>
            </label>
            <button
              type="button"
              onClick={handleGenerateRandomSlug}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Shuffle className="w-3 h-3" />
              <span>Generate Random</span>
            </button>
          </div>
          <div className="relative flex items-center">
            <Input
              type="text"
              className="h-12 pl-4 pr-26 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:border-indigo-500 transition-all font-mono"
              placeholder="e.g. 8-char alias or custom"
              value={linkData.slug}
              onChange={(e) => {
                setLinkData((prev) => ({ ...prev, slug: e.target.value }));
              }}
              required={true}
            />
            <button
              type="button"
              onClick={handleGenerateRandomSlug}
              title="Generate random 8-character slug"
              className="absolute right-1.5 h-9 px-3 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer border border-indigo-100/80 active:scale-95"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Auto-fills when entering a URL, or click &quot;Random&quot; to
            generate an 8-character slug.
          </p>
        </div>

        {/* Expiration DateTime */}
        <div className="space-y-1.5">
          <label className="text-xs sm:text-sm font-semibold text-slate-700 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-indigo-500" />
            <span>Expiration Date &amp; Time</span>
          </label>
          <Input
            min={blockOlddate}
            className="h-12 px-4 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:border-indigo-500 transition-all"
            type="datetime-local"
            value={linkData.datetime}
            onChange={(e) => {
              setLinkData((prev) => ({ ...prev, datetime: e.target.value }));
            }}
            required={true}
          />
        </div>
      </div>

      <div
        className={`flex flex-wrap items-center gap-2.5 ${onCancel ? "justify-end pt-1" : "justify-start"
          }`}
      >
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            className="h-12 px-5 text-sm font-medium text-slate-600 hover:text-slate-800 rounded-xl cursor-pointer"
          >
            Cancel
          </Button>
        )}
        <Button
          className="h-12 px-8 text-sm sm:text-base font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white shadow-md shadow-indigo-500/25 cursor-pointer rounded-xl flex items-center gap-2 transition-all"
          type="submit"
          disabled={isSubmitting}
        >
          <Plus className="w-4 h-4" />
          <span>{isSubmitting ? "Generating Short Link..." : submitLabel}</span>
        </Button>
      </div>
    </form>
  );
}
