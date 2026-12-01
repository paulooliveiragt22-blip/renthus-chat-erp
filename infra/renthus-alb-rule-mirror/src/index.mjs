import {
    DescribeRulesCommand,
    ElasticLoadBalancingV2Client,
    ModifyRuleCommand,
} from "@aws-sdk/client-elastic-load-balancing-v2";

const client = new ElasticLoadBalancingV2Client({});

const SOURCE_RULE_ARN = process.env.SOURCE_RULE_ARN ?? "";
const TARGET_RULE_ARN = process.env.TARGET_RULE_ARN ?? "";

function forwardGroups(rule) {
    const action = rule?.Actions?.find((item) => item.Type === "forward");
    if (!action) return [];
    if (action.ForwardConfig?.TargetGroups?.length) {
        return action.ForwardConfig.TargetGroups.map((group) => ({
            TargetGroupArn: group.TargetGroupArn,
            Weight: group.Weight ?? 1,
        }));
    }
    return action.TargetGroupArn ? [{ TargetGroupArn: action.TargetGroupArn, Weight: 1 }] : [];
}

function effective(groups) {
    const total = groups.reduce((sum, group) => sum + group.Weight, 0);
    return groups
        .filter((group) => group.Weight > 0)
        .map((group) => `${group.TargetGroupArn}=${Math.round((group.Weight / total) * 1000)}`)
        .sort()
        .join("|");
}

export const handler = async () => {
    if (!SOURCE_RULE_ARN || !TARGET_RULE_ARN) {
        throw new Error("SOURCE_RULE_ARN e TARGET_RULE_ARN sao obrigatorios");
    }
    const { Rules = [] } = await client.send(
        new DescribeRulesCommand({ RuleArns: [SOURCE_RULE_ARN, TARGET_RULE_ARN] })
    );
    const source = Rules.find((rule) => rule.RuleArn === SOURCE_RULE_ARN);
    const target = Rules.find((rule) => rule.RuleArn === TARGET_RULE_ARN);
    const sourceGroups = forwardGroups(source);
    if (sourceGroups.length === 0 || !sourceGroups.some((group) => group.Weight > 0)) {
        throw new Error("regra de origem sem forward valido");
    }
    if (effective(sourceGroups) === effective(forwardGroups(target))) {
        return { changed: false };
    }
    await client.send(
        new ModifyRuleCommand({
            RuleArn: TARGET_RULE_ARN,
            Actions: [{ Type: "forward", ForwardConfig: { TargetGroups: sourceGroups } }],
        })
    );
    console.log(JSON.stringify({ changed: true, groups: sourceGroups }));
    return { changed: true };
};
