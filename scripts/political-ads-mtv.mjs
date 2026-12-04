import { disclosed, isoDate, noticeId } from './political-ads-normalize.mjs';

const source = { slug: 'mtv', name: 'MTV', url: 'https://www.mtvspotti.fi/poliittinen-mainonta/avoimuusrekisteri/' };
const publicPageData = new URL(`/page-data${new URL(source.url).pathname}page-data.json`, source.url).href;

export const mtvAdapter = {
  source,
  async fetchNotices(readPage) {
    const response = await readPage(publicPageData, { format: 'json' });
    const pageData = typeof response === 'string' ? JSON.parse(response) : response;
    const rows = pageData?.result?.data?.notifications?.nodes;
    if (pageData?.path !== new URL(source.url).pathname || !Array.isArray(rows)) throw new Error('MTV notice list could not be verified');
    return rows;
  },
  parseNotice(row) {
    if (!/^[a-z\d]+$/iu.test(row?.contentful_id ?? '')) throw new Error('MTV disclosure identifier is invalid');
    const content = JSON.parse(row?.registerContent?.internal?.content || '{}');
    const sponsorName = disclosed(content.advertiserName);
    if (!sponsorName) throw new Error('MTV disclosure sponsor is missing');
    const publicationDate = isoDate(row.publishDate?.slice(0, 10));
    return {
      id: noticeId(source.slug, row.contentful_id), publisherSlug: source.slug,
      noticeUrl: new URL(`../ilmoitus/${row.contentful_id}`, source.url).href,
      sponsorName, advertiserName: null, payerName: disclosed(content.payerName), controllingEntity: null, businessId: null,
      publisherSpendCents: null, totalCampaignSpendCents: null, fundingType: null, fundingOrigin: null,
      channels: ['tv'], mediaBrands: [], purpose: disclosed(content.campaignName), electionOrProcess: null,
      publicationDate, startDate: null, endDate: null
    };
  }
};
