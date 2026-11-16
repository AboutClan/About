import { Box, Flex } from "@chakra-ui/react";
import dayjs from "dayjs";

import ParticipationBar from "@/components/atoms/bars/ParticipationBar";
import { IProfileCommentCard } from "@/components/molecules/cards/ProfileCommentCard";
import SocialingScoreBadge from "@/components/molecules/SocialingScoreBadge";
import ProfileCardColumn from "@/components/organisms/ProfileCardColumn";
import { SECRET_USER_SUMMARY } from "@/constants/serviceConstants/userConstants";
import GatherDateParticipationChart, {
  IGatherDateParticipationStat,
} from "@/features/gather/screens/detail/GatherDateParticipationChart";
import GatherOfficialParticipationChart from "@/features/gather/screens/detail/GatherOfficialParticipationChart";
import { getApplicantCount } from "@/features/gather/utils/getApplicantCount";
import {
  canSeeRealName,
  getFallbackAvatar,
  PUBLIC_PROFILE_LOCKED_TOAST,
  withDisplayNickname,
} from "@/features/gather/utils/memberDisplay";
import { useDefaultNicknamesQuery } from "@/features/user/hooks/queries";
import { useUserInfo } from "@/hooks/custom/UserHooks";
import {
  GatherCategory,
  IGather,
  IGatherParticipants,
} from "@/types/models/gatherTypes/gatherTypes";
import { IUser, UserSimpleInfoProps } from "@/types/models/userTypes/userInfoTypes";
import { birthToAge } from "@/utils/convertUtils/convertTypes";

interface IGatherParticipation {
  data: IGather;
  gatherType: GatherCategory;
  /** 공개 페이지: 프로필 이동 대신 안내 토스트, 실명 숨김 */
  isPublic?: boolean;
}

function GatherParticipation({ data, gatherType, isPublic }: IGatherParticipation) {
  const { data: nicknamePool } = useDefaultNicknamesQuery();
  const userInfo = useUserInfo();
  // 운영진·모임장·참여자는 "닉네임 (실명)"으로 본다(공개 페이지 제외)
  const showRealName =
    !isPublic &&
    canSeeRealName(
      userInfo,
      data?.user as IUser,
      data?.participants as { user?: UserSimpleInfoProps }[],
    );
  const profileLockedToast = isPublic ? PUBLIC_PROFILE_LOCKED_TOAST : undefined;
  const status = data.status;
  const participantsCnt = data.participants.reduce(
    (acc, par) => acc + 1 + (par.withCompanion ? 1 : 0),
    0,
  );
  const applicantCount = getApplicantCount(participantsCnt, data.waiting?.length ?? 0, data.id);

  const findVoterUser = (voter: UserSimpleInfoProps | string) => {
    if (typeof voter !== "string" && (voter as IUser)?.gender) return voter as IUser;
    const voterId = typeof voter === "string" ? voter : voter?.uid || voter?._id;
    return data.participants.find((p) => {
      const u = p.user as UserSimpleInfoProps;
      return u?.uid === voterId || u?._id === voterId;
    })?.user as IUser | undefined;
  };

  const getSelectedDatesText = (par: IGatherParticipants) => {
    const user = par.user as UserSimpleInfoProps;
    const votedDates = (data.dateOptions || []).filter((option) =>
      option.voters?.some((voter) =>
        typeof voter === "string"
          ? voter === user?.uid || voter === user?._id
          : voter?.uid === user?.uid || voter?._id === user?._id,
      ),
    );
    return votedDates.map((option) => dayjs(option.date).format("M월 D일(ddd)")).join(", ");
  };

  const dateParticipationStats: IGatherDateParticipationStat[] =
    gatherType === "openGather"
      ? (data.dateOptions || []).map((option) => {
          let male = 0;
          let female = 0;
          (option.voters || []).forEach((voter) => {
            const gender = findVoterUser(voter)?.gender;
            if (gender === "남성") male++;
            else if (gender === "여성") female++;
          });
          return { date: option.date, male, female };
        })
      : [];

  const getParticipantGenderBirth = (par: IGatherParticipants) => {
    if (par.isDummy) return { gender: par.dummyGender, birth: par.dummyBirth };
    const user = par.user as IUser;
    return { gender: user?.gender, birth: user?.birth };
  };

  /** 더미 참여자 중 user 레퍼런스가 없는 데이터가 존재한다(구버전 스크립트로 주입된 케이스).
   *  user가 비어 있으면 dummy 필드로 최소 정보를 만들어 카드가 깨지지 않게 한다. */
  const getParticipantUser = (par: IGatherParticipants): UserSimpleInfoProps =>
    par.user ??
    ({
      ...SECRET_USER_SUMMARY,
      _id: par.dummyId || "",
      uid: par.dummyId || "",
      avatar: getFallbackAvatar(par.dummyId || ""),
      gender: par.dummyGender,
      birth: par.dummyBirth || "000101",
      comment: "",
    } as unknown as UserSimpleInfoProps);

  const getOpenGatherMemo = (par: IGatherParticipants) => {
    const { gender, birth } = getParticipantGenderBirth(par);
    const age = birthToAge(birth);
    return [gender, age ? `${age}세` : null, getSelectedDatesText(par) || "날짜 미정"]
      .filter(Boolean)
      .join(" · ");
  };

  const getGenderAgeMemo = (par: IGatherParticipants) => {
    const { gender, birth } = getParticipantGenderBirth(par);
    const age = birthToAge(birth);
    return [gender, age ? `${age}세` : null].filter(Boolean).join(" · ");
  };

  // 익명 처리 없이 아바타/프로필 사진과 닉네임(없으면 기본 닉네임)을 보여 준다.
  const organizerCard = {
    user: withDisplayNickname(
      data?.user as IUser,
      `organizer-${data?.id}`,
      nicknamePool,
      showRealName,
    ),
    memo: (data?.user as IUser)?.comment,
    rightComponent: <SocialingScoreBadge user={data?.user as UserSimpleInfoProps} size="sm" />,
    // 운영진이 여는 공식·상시 행사는 방장 배지(왕관)를 달지 않는다
    crownType:
      gatherType === "officialGather" || gatherType === "regularGather"
        ? undefined
        : ("main" as const),
    profileLockedToast,
  };

  const userCardArr: IProfileCommentCard[] = (
    data?.participants ? [...data.participants] : []
  ).flatMap((par, idx) => {
    const parUser = getParticipantUser(par);
    const card: IProfileCommentCard = {
      user: withDisplayNickname(
        parUser,
        `${data?.id}-${parUser?._id || idx}`,
        nicknamePool,
        showRealName,
      ),
      memo:
        gatherType === "openGather"
          ? getOpenGatherMemo(par)
          : gatherType === "officialGather"
            ? getGenderAgeMemo(par)
            : (parUser as IUser)?.comment,
      rightComponent: <SocialingScoreBadge user={parUser} size="sm" />,
      profileLockedToast,
    };
    return par.withCompanion ? [card, card] : [card];
  });

  const isAdminOpen =
    (data?.user as IUser)?._id === "65df1ddcd73ecfd250b42c89" && data?.memberCnt?.max !== 1;

  return (
    <>
      <Flex flexDir="column" px={5}>
        <ParticipationBar
          type={status as "open" | "pending"}
          participantsCnt={participantsCnt + (isAdminOpen ? 0 : 1)}
          maxCnt={data?.memberCnt.max}
          rightText={
            gatherType === "officialGather" ? (
              <>
                {status === "pending" ? "현재 신청중인 인원" : "총 신청 인원"}{" "}
                <Box as="span" fontWeight={600}>
                  {applicantCount}명
                </Box>
              </>
            ) : undefined
          }
        />
        <ProfileCardColumn
          hasCommentButton={false}
          userCardArr={[...(!isAdminOpen ? [organizerCard] : []), ...userCardArr]}
        />
      </Flex>
      {gatherType === "openGather" && !!dateParticipationStats.length && (
        <GatherDateParticipationChart stats={dateParticipationStats} minRequired={5} />
      )}
      {gatherType === "officialGather" && <GatherOfficialParticipationChart data={data} />}
    </>
  );
}

export default GatherParticipation;
